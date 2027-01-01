import { and, desc, eq, lt, or, sql } from "drizzle-orm";
import { type Db, db } from "../db/index.js";
import { clientLinks, emailDeliveries, proposals, proposalVersions, sections, supportingFiles, users } from "../db/schema.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../utils/errors/http-error.js";
import { type Intake, type ListProposalsRequest, termFields, type UpdateTermRequest } from "../utils/validators.js";
import { logActivity } from "./activity-service.js";
import { findApprovers, findUnsentEmails, listApprovals } from "./approval-queries.js";
import type { SessionUser } from "./auth-service.js";
import { closeStaleRun, hashInputs, latestRun } from "./generation-run-service.js";
import { listMaterials } from "./material-queries.js";
import { nextSteps } from "./proposal-document.js";
import { canApprove, canEdit, canRevise, canSend, canView, isEditable, isFinal } from "./proposal-policy.js";
import { getDelivery, sendCutoff } from "./send-queries.js";
import { findBlockers, isOutdated } from "./submission-checks.js";

const PAGE_SIZE = 20;

export async function findProposal(tx: Db, user: SessionUser, id: string) {
  const [proposal] = await tx.select().from(proposals).where(eq(proposals.id, id));
  // The same answer for missing and forbidden, so IDs can't be probed.
  if (!proposal || !canView(user, proposal)) throw new NotFoundError();
  return proposal;
}

export const latestVersion = (tx: Db, proposalId: string) =>
  tx
    .select()
    .from(proposalVersions)
    .where(eq(proposalVersions.proposalId, proposalId))
    .orderBy(desc(proposalVersions.versionNumber))
    .limit(1);

/** Checks permission without locking. Use before slow work that must not hold a transaction. */
export async function requireEditable(user: SessionUser, id: string, tx: Db = db) {
  const proposal = await findProposal(tx, user, id);
  if (!canEdit(user, proposal)) throw new ForbiddenError("Only the owner can change this proposal.");
  return proposal;
}

/** Call first in a transaction that changes or submits a draft or returned proposal. The lock makes other changes wait. */
export async function lockDraft(tx: Db, user: SessionUser, id: string) {
  await requireEditable(user, id, tx);
  const [version] = await latestVersion(tx, id).for("update");
  if (!version) throw new NotFoundError();
  if (!isEditable(version.status)) {
    throw new ConflictError("Only a draft or a returned proposal can be changed.", "not_draft");
  }
  if (await closeStaleRun(tx, version.id)) {
    throw new ConflictError("A draft is being generated. Wait for it to finish.", "generating");
  }
  return version;
}

/** Moves the proposal to the top of the list. */
export const touchProposal = (tx: Db, id: string) =>
  tx.update(proposals).set({ updatedAt: new Date() }).where(eq(proposals.id, id));

/** Returns the proposal with one version, the latest by default, and everything its page shows. */
export async function getProposal(user: SessionUser, id: string, versionNumber?: number) {
  const proposal = await findProposal(db, user, id);
  const [[owner], versions, materials] = await Promise.all([
    db.select({ name: users.name }).from(users).where(eq(users.id, proposal.ownerId)),
    db
      .select()
      .from(proposalVersions)
      .where(eq(proposalVersions.proposalId, id))
      .orderBy(desc(proposalVersions.versionNumber)),
    listMaterials(db, id),
  ]);
  const version = versionNumber ? versions.find((item) => item.versionNumber === versionNumber) : versions[0];
  if (versionNumber && !version) throw new NotFoundError();
  const isLatest = version === versions[0];
  const [draft, runs, approvals, approvers, delivery] = version
    ? await Promise.all([
        db
          .select({
            kind: sections.kind,
            content: sections.content,
            candidateContent: sections.candidateContent,
            candidateWarnings: sections.candidateWarnings,
            warnings: sections.warnings,
            inputHash: sections.inputHash,
            edited: sections.edited,
            revision: sections.revision,
            updatedAt: sections.updatedAt,
          })
          .from(sections)
          .where(eq(sections.versionId, version.id)),
        latestRun(db, version.id),
        listApprovals(db, version.id),
        findApprovers(db, proposal, version),
        getDelivery(db, version.id),
      ])
    : [[], { run: null, draftedFrom: null }, [], [], null];
  const unsent = version && isLatest ? await findUnsentEmails(db, user, proposal, version) : null;
  const editable = canEdit(user, proposal) && isLatest && !!version && isEditable(version.status);
  const currentHash = version ? hashInputs(version, materials) : "";
  const conflicts = runs.draftedFrom?.conflicts ?? [];

  return {
    ...proposal,
    ownerName: owner!.name,
    canEdit: editable,
    canRevise: canEdit(user, proposal) && isLatest && !!version && canRevise(version.status),
    canApprove:
      isLatest && version?.status === "pending_approval" && canApprove(user, proposal, version),
    canSend: canEdit(user, proposal) && isLatest && !!version && canSend(version.status),
    delivery,
    hasPdf: !!version && isFinal(version.status),
    /** Fixed wording that ends the document, so an approver reads all of it. */
    nextSteps: nextSteps(version?.salespersonName ?? null),
    /** What stops the owner from submitting it. */
    blockers: editable ? findBlockers(version, draft, conflicts, currentHash) : [],
    /** Who the owner can ask, while it can be submitted or is waiting. */
    approvers:
      canEdit(user, proposal) && isLatest && (editable || version?.status === "pending_approval")
        ? approvers.map(({ id, name }) => ({ id, name }))
        : [],
    /** The person asked has since been deactivated or can no longer approve. */
    askedUnavailable:
      version?.status === "pending_approval" &&
      !!approvals[0]?.askedId &&
      !approvers.some(({ id }) => id === approvals[0]!.askedId),
    /** False when nobody else could approve it. */
    hasApprover: approvers.length > 0,
    approvals,
    /** Approval emails that this user can send again. */
    failedEmails: (unsent?.emails ?? [])
      .filter(({ sending }) => !sending)
      .map(({ row, recipient }) => ({ id: row.id, name: recipient.name, error: row.error, errorRef: row.errorRef })),
    emailsSending: unsent?.emails.some(({ sending }) => sending) ?? false,
    isLatest,
    version: version ?? null,
    versions: versions.map(({ versionNumber, status, createdAt }) => ({ versionNumber, status, createdAt })),
    sections: draft.map(({ inputHash, ...section }) => ({
      ...section,
      /** The intake or material changed after this text was written or last saved. */
      outdated: isLatest && isOutdated({ inputHash }, currentHash),
    })),
    materials,
    run: runs.run,
    conflicts,
  };
}

export async function listProposals(user: SessionUser, { cursor, status }: ListProposalsRequest["query"]) {
  const latest = db
    .selectDistinctOn([proposalVersions.proposalId], {
      proposalId: proposalVersions.proposalId,
      versionId: proposalVersions.id,
      status: proposalVersions.status,
      companyName: proposalVersions.companyName,
      clientName: proposalVersions.clientName,
      estimatedPricing: proposalVersions.estimatedPricing,
    })
    .from(proposalVersions)
    .orderBy(proposalVersions.proposalId, desc(proposalVersions.versionNumber))
    .as("latest");
  const lastSend = db
    .selectDistinctOn([clientLinks.versionId], {
      versionId: clientLinks.versionId,
      status: emailDeliveries.status,
      createdAt: emailDeliveries.createdAt,
    })
    .from(emailDeliveries)
    .innerJoin(clientLinks, eq(clientLinks.id, emailDeliveries.clientLinkId))
    .where(eq(emailDeliveries.kind, "proposal"))
    .orderBy(clientLinks.versionId, desc(emailDeliveries.createdAt))
    .as("last_send");
  const rows = await db
    .select({
      id: proposals.id,
      companyName: latest.companyName,
      clientName: latest.clientName,
      status: latest.status,
      estimatedPricing: latest.estimatedPricing,
      /** Approved but not sent, because the last attempt failed or was interrupted. */
      sendFailed: sql<boolean>`${latest.status} = 'approved' and coalesce(${or(
        eq(lastSend.status, "failed"),
        and(eq(lastSend.status, "pending"), lt(lastSend.createdAt, sendCutoff())),
      )}, false)`,
      ownerName: users.name,
      updatedAt: proposals.updatedAt,
    })
    .from(proposals)
    .innerJoin(latest, eq(latest.proposalId, proposals.id))
    .innerJoin(users, eq(users.id, proposals.ownerId))
    .leftJoin(lastSend, eq(lastSend.versionId, latest.versionId))
    .where(
      and(
        user.role === "approver" ? undefined : eq(proposals.ownerId, user.id),
        status && eq(latest.status, status),
        cursor &&
          or(
            lt(proposals.updatedAt, cursor.updatedAt),
            and(eq(proposals.updatedAt, cursor.updatedAt), lt(proposals.id, cursor.id)),
          ),
      ),
    )
    .orderBy(desc(proposals.updatedAt), desc(proposals.id))
    .limit(PAGE_SIZE + 1);
  const page = rows.slice(0, PAGE_SIZE);
  const last = page.at(-1);
  return {
    proposals: page,
    nextCursor: last && rows.length > PAGE_SIZE ? `${last.updatedAt.toISOString()}_${last.id}` : null,
  };
}

export async function createProposal(user: SessionUser, intake: Intake) {
  return db.transaction(async (tx) => {
    const [proposal] = await tx
      .insert(proposals)
      // Set here because the database keeps microseconds, which the list cursor can't carry.
      .values({ ownerId: user.id, createdBy: user.id, updatedAt: new Date() })
      .returning({ id: proposals.id });
    const proposalId = proposal!.id;
    const [version] = await tx
      .insert(proposalVersions)
      .values({ ...intake, salespersonName: user.name, proposalId, versionNumber: 1, createdBy: user.id })
      .returning({ id: proposalVersions.id });
    await logActivity(tx, {
      actor: { type: "user", id: user.id },
      action: "proposal.created",
      proposalId,
      versionId: version!.id,
    });
    return { id: proposalId };
  });
}

export async function updateIntake(user: SessionUser, id: string, intake: Intake) {
  await db.transaction(async (tx) => {
    const version = await lockDraft(tx, user, id);
    const changed = (Object.keys(intake) as (keyof Intake)[]).filter(
      (key) => intake[key] !== undefined && intake[key] !== version[key],
    );
    if (changed.length === 0) return;
    await tx.update(proposalVersions).set(intake).where(eq(proposalVersions.id, version.id));
    if (changed.includes("clientName") || changed.includes("companyName")) {
      // Relevance was judged for a different client, so it and the decisions based on it no longer hold.
      await tx
        .update(supportingFiles)
        .set({ relevance: null, relevanceReason: null, otherClients: null, kept: null })
        .where(eq(supportingFiles.proposalId, id));
    }
    await touchProposal(tx, id);
    await logActivity(tx, {
      actor: { type: "user", id: user.id },
      action: "proposal.intake_updated",
      proposalId: id,
      versionId: version.id,
      details: { fields: changed },
    });
  });
}

/** Changes the timeline or pricing from the draft. There is one value, so the intake changes with it. */
export async function updateTerm(
  user: SessionUser,
  { id, term }: UpdateTermRequest["params"],
  { content, previous }: UpdateTermRequest["body"],
) {
  const field = termFields[term];
  await db.transaction(async (tx) => {
    const version = await lockDraft(tx, user, id);
    if (version[field] !== previous) {
      throw new ConflictError(
        "This section changed since you opened it. Copy anything you want to keep, then look at the latest text.",
        "stale_section",
      );
    }
    if (content === previous) return;
    await tx.update(proposalVersions).set({ [field]: content }).where(eq(proposalVersions.id, version.id));
    await touchProposal(tx, id);
    await logActivity(tx, {
      actor: { type: "user", id: user.id },
      action: "proposal.intake_updated",
      proposalId: id,
      versionId: version.id,
      details: { fields: [field] },
    });
  });
}
