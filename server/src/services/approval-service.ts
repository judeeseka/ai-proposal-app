import { randomUUID } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { type Db, db } from "../db/index.js";
import { approvals, emailDeliveries, proposalVersions, sections } from "../db/schema.js";
import { ConflictError, ForbiddenError, NotFoundError, UnprocessableEntityError } from "../utils/errors/http-error.js";
import { proposalUrl } from "../utils/proposal-url.js";
import type { AskApproverRequest, DecideApprovalRequest } from "../utils/validators.js";
import { logActivity } from "./activity-service.js";
import { approvalDecisionEmail, approvalRequestEmail } from "./approval-email.js";
import { findApprovers, findOwner, findUnsentEmails, listPendingApprovals } from "./approval-queries.js";
import type { SessionUser } from "./auth-service.js";
import { type Email, notify } from "./delivery-service.js";
import { hashInputs, latestRun } from "./generation-run-service.js";
import { listMaterials } from "./material-queries.js";
import { canApprove } from "./proposal-policy.js";
import { findProposal, latestVersion, lockDraft, requireEditable, touchProposal } from "./proposal-service.js";
import { findBlockers } from "./submission-checks.js";

type Recipient = { id: string; name: string; email: string };
type Notice = {
  /** Whose action the email is about. Replies go to them. */
  sender: SessionUser;
  approval: Pick<typeof approvals.$inferSelect, "id" | "decision" | "comment">;
  proposalId: string;
  version: Pick<typeof proposalVersions.$inferSelect, "id" | "companyName">;
};

/** The first send and a resend both use this, so they can't differ. A submission without a decision is a request. */
function writeEmail({ sender, approval, proposalId, version }: Notice, recipient: Recipient, delivery: Email["delivery"]): Email {
  const { decision, comment } = approval;
  const common = { name: recipient.name, companyName: version.companyName, url: proposalUrl(proposalId) };
  return {
    delivery,
    to: { name: recipient.name, address: recipient.email },
    // The email invites questions, and the sender address may not be read.
    replyTo: sender.email,
    ...(decision
      ? approvalDecisionEmail({ ...common, decidedBy: sender.name, decision, hasComment: comment !== null })
      : approvalRequestEmail({ ...common, submittedBy: sender.name })),
    log: {
      action: decision ? "proposal.approval_decision_email" : "proposal.approval_request_email",
      targetUserId: recipient.id,
      proposalId,
      versionId: version.id,
    },
  };
}

/** Call in the transaction that changes the status, so the record of who to tell is saved with it. */
async function prepareEmails(tx: Db, notice: Notice, recipients: Recipient[]): Promise<Email[]> {
  if (recipients.length === 0) return [];
  const kind = notice.approval.decision ? ("approval_decision" as const) : ("approval_request" as const);
  const rows = await tx
    .insert(emailDeliveries)
    // Each email gets its own key. The locked change happens once, so these do too.
    .values(
      recipients.map(({ email }) => ({
        kind,
        approvalId: notice.approval.id,
        recipient: email,
        idempotencyKey: randomUUID(),
      })),
    )
    // Someone emailed about this before, now asked or emailed again. The new key stops the email service
    // dropping it as a repeat, and the new start time makes it count as under way.
    .onConflictDoUpdate({
      target: [emailDeliveries.approvalId, emailDeliveries.kind, emailDeliveries.recipient],
      set: {
        status: "pending",
        error: null,
        errorRef: null,
        providerRef: null,
        sentAt: null,
        idempotencyKey: sql`excluded.idempotency_key`,
        createdAt: new Date(),
      },
    })
    .returning({
      id: emailDeliveries.id,
      idempotencyKey: emailDeliveries.idempotencyKey,
      recipient: emailDeliveries.recipient,
    });
  return recipients.map((user) => writeEmail(notice, user, rows.find((row) => row.recipient === user.email)!));
}

export const getApprovalQueue = (user: SessionUser) => listPendingApprovals(db, user);

type Approver = Awaited<ReturnType<typeof findApprovers>>[number];

/** Who to ask. Null when nobody can approve this yet, which doesn't stop a submission. */
function chooseApprover(eligible: Approver[], approverId: string | undefined) {
  if (approverId) {
    const chosen = eligible.find(({ id }) => id === approverId);
    if (!chosen) throw new UnprocessableEntityError("That person can't approve this proposal. Choose someone else.", "bad_approver");
    return chosen;
  }
  if (eligible.length > 1) throw new UnprocessableEntityError("Choose who should approve this.", "no_approver");
  return eligible[0] ?? null;
}

/** Locks the proposal for editing until an approver decides (FR-15). */
export async function submitProposal(user: SessionUser, proposalId: string, approverId?: string) {
  const emails = await db.transaction(async (tx) => {
    const version = await lockDraft(tx, user, proposalId);
    const draft = await tx.select().from(sections).where(eq(sections.versionId, version.id));
    const [{ draftedFrom }, materials] = await Promise.all([latestRun(tx, version.id), listMaterials(tx, proposalId)]);
    const [blocker] = findBlockers(version, draft, draftedFrom?.conflicts ?? [], hashInputs(version, materials));
    if (blocker) throw new UnprocessableEntityError(`This isn't ready to submit. ${blocker}`, "not_ready");
    const proposal = await findProposal(tx, user, proposalId);
    const chosen = chooseApprover(await findApprovers(tx, proposal, version), approverId);

    await tx.update(proposalVersions).set({ status: "pending_approval" }).where(eq(proposalVersions.id, version.id));
    const [approval] = await tx
      .insert(approvals)
      .values({ versionId: version.id, submittedBy: user.id, assignedTo: chosen?.id, assignedAt: chosen && new Date() })
      .returning();
    await touchProposal(tx, proposalId);
    await logActivity(tx, {
      actor: { type: "user", id: user.id },
      action: "proposal.submitted",
      targetUserId: chosen?.id,
      proposalId,
      versionId: version.id,
      details: { approvalId: approval!.id },
    });

    return prepareEmails(tx, { sender: user, approval: approval!, proposalId, version }, chosen ? [chosen] : []);
  });
  return notify({ type: "user", id: user.id }, emails);
}

/** Asks another approver while the proposal waits. Whoever was asked before can still decide. */
export async function askApprover(
  user: SessionUser,
  proposalId: string,
  { approvalId, approverId }: AskApproverRequest["body"],
) {
  const emails = await db.transaction(async (tx) => {
    const proposal = await requireEditable(user, proposalId, tx);
    const [version] = await latestVersion(tx, proposalId).for("update");
    if (!version) throw new NotFoundError();
    const [approval] = await tx
      .select()
      .from(approvals)
      .where(and(eq(approvals.id, approvalId), eq(approvals.versionId, version.id), isNull(approvals.decision)));
    if (!approval || version.status !== "pending_approval") {
      throw new ConflictError("This proposal isn't waiting for approval.", "not_pending");
    }
    const chosen = chooseApprover(await findApprovers(tx, proposal, version), approverId)!;
    // A second click. The first one has already sent the email.
    if (approval.assignedTo === chosen.id) return [];
    await tx
      .update(approvals)
      .set({ assignedTo: chosen.id, assignedAt: new Date() })
      .where(eq(approvals.id, approval.id));
    await touchProposal(tx, proposalId);
    await logActivity(tx, {
      actor: { type: "user", id: user.id },
      action: "proposal.approver_asked",
      targetUserId: chosen.id,
      proposalId,
      versionId: version.id,
      details: { approvalId },
    });
    return prepareEmails(tx, { sender: user, approval, proposalId, version }, [chosen]);
  });
  return notify({ type: "user", id: user.id }, emails);
}

/** Approves the submission the approver was reading, or returns it with a comment (FR-16). */
export async function decideApproval(
  user: SessionUser,
  proposalId: string,
  { approvalId, decision, comment }: DecideApprovalRequest["body"],
) {
  const emails = await db.transaction(async (tx) => {
    const proposal = await findProposal(tx, user, proposalId);
    const [version] = await latestVersion(tx, proposalId).for("update");
    if (!version) throw new NotFoundError();
    if (!canApprove(user, proposal, version)) {
      throw new ForbiddenError("Someone who didn't write this proposal has to approve it.");
    }
    if (version.status !== "pending_approval") {
      throw new ConflictError("This proposal isn't waiting for approval.", "not_pending");
    }
    const [approval] = await tx
      .update(approvals)
      .set({ decision, comment, decidedBy: user.id, decidedAt: new Date() })
      .where(and(eq(approvals.id, approvalId), eq(approvals.versionId, version.id), isNull(approvals.decision)))
      .returning();
    if (!approval) {
      throw new ConflictError(
        "This proposal was submitted again since you opened it. Read the latest text, then decide.",
        "stale_approval",
      );
    }
    await tx.update(proposalVersions).set({ status: decision }).where(eq(proposalVersions.id, version.id));
    await touchProposal(tx, proposalId);
    await logActivity(tx, {
      actor: { type: "user", id: user.id },
      action: `proposal.${decision}`,
      proposalId,
      versionId: version.id,
      details: { approvalId },
    });

    return prepareEmails(
      tx,
      { sender: user, approval, proposalId, version },
      await findOwner(tx, proposal.ownerId),
    );
  });
  return notify({ type: "user", id: user.id }, emails);
}

/** Sends again only what failed, for the person whose submission or decision it was about. */
export async function resendEmails(user: SessionUser, proposalId: string) {
  const emails = await db.transaction(async (tx) => {
    const proposal = await findProposal(tx, user, proposalId);
    // The lock makes a second click wait, and by then nothing is marked as failed.
    const [version] = await latestVersion(tx, proposalId).for("update");
    if (!version) throw new NotFoundError();
    const unsent = await findUnsentEmails(tx, user, proposal, version);
    const failed = unsent?.emails.filter(({ sending }) => !sending) ?? [];
    if (!unsent || failed.length === 0) {
      throw new ConflictError("There is no failed email to send again.", "nothing_to_resend");
    }
    return prepareEmails(
      tx,
      { sender: user, approval: unsent.approval, proposalId, version },
      failed.map(({ recipient }) => recipient),
    );
  });
  return notify({ type: "user", id: user.id }, emails);
}
