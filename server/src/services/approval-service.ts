import { randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { env } from "../config/env.js";
import { type Db, db } from "../db/index.js";
import { approvals, emailDeliveries, proposalVersions, sections, users } from "../db/schema.js";
import { describeError } from "../utils/errors/app-error.js";
import { ConflictError, ForbiddenError, NotFoundError, UnprocessableEntityError } from "../utils/errors/http-error.js";
import { logger } from "../utils/logger.js";
import type { DecideApprovalRequest } from "../utils/validators.js";
import { logActivity } from "./activity-service.js";
import { approvalDecisionEmail, approvalRequestEmail } from "./approval-email.js";
import { findApprovers, listPendingApprovals } from "./approval-queries.js";
import type { SessionUser } from "./auth-service.js";
import { deliver, type Email } from "./delivery-service.js";
import { canApprove } from "./proposal-policy.js";
import { findProposal, latestVersion, lockDraft, touchProposal } from "./proposal-service.js";
import { findBlockers } from "./submission-checks.js";

type Submission = { approvalId: string; proposalId: string; versionId: string };

/** The page asks for a sign-in, so the link carries no token. */
const proposalUrl = (id: string) => `${env.APP_URL}/dashboard/proposals/${id}`;

/** Call in the transaction that changes the status, so the record of who to tell is saved with it. */
async function prepareEmails(
  tx: Db,
  { approvalId, proposalId, versionId }: Submission,
  kind: "approval_request" | "approval_decision",
  recipients: { id: string; name: string; email: string }[],
  write: (recipient: { name: string }) => { subject: string; html: string },
): Promise<Email[]> {
  if (recipients.length === 0) return [];
  const rows = await tx
    .insert(emailDeliveries)
    // One action can send several emails, so each gets its own key. The status change happens once, so these do too.
    .values(recipients.map(({ email }) => ({ kind, approvalId, recipient: email, idempotencyKey: randomUUID() })))
    .returning({
      id: emailDeliveries.id,
      idempotencyKey: emailDeliveries.idempotencyKey,
      recipient: emailDeliveries.recipient,
    });
  return recipients.map((user) => ({
    delivery: rows.find((row) => row.recipient === user.email)!,
    to: { name: user.name, address: user.email },
    ...write(user),
    log: { action: `proposal.${kind}_email`, targetUserId: user.id, proposalId, versionId },
  }));
}

export const getApprovalQueue = (user: SessionUser) => listPendingApprovals(db, user);

/** Runs after the status is saved. A failed email is recorded and counted, and never undoes the change. */
async function notify(actor: SessionUser, emails: Email[]) {
  const results = await Promise.all(
    emails.map((email) =>
      deliver(actor, email).catch((error: unknown) => {
        const errorRef = randomUUID();
        logger.error({ referenceId: errorRef, ...email.log, error: describeError(error) }, "Email result was not saved");
        return { status: "failed" as const, errorRef };
      }),
    ),
  );
  const failed = results.filter((result) => result.status === "failed");
  return { sent: results.length - failed.length, failed: failed.length, errorRef: failed[0]?.errorRef ?? null };
}

/** Locks the proposal for editing until an approver decides (FR-15). */
export async function submitProposal(user: SessionUser, proposalId: string) {
  const emails = await db.transaction(async (tx) => {
    const version = await lockDraft(tx, user, proposalId);
    const draft = await tx.select().from(sections).where(eq(sections.versionId, version.id));
    const [blocker] = findBlockers(version, draft);
    if (blocker) throw new UnprocessableEntityError(`This isn't ready to submit. ${blocker}`, "not_ready");

    await tx.update(proposalVersions).set({ status: "pending_approval" }).where(eq(proposalVersions.id, version.id));
    const [approval] = await tx
      .insert(approvals)
      .values({ versionId: version.id, submittedBy: user.id })
      .returning({ id: approvals.id });
    await touchProposal(tx, proposalId);
    await logActivity(tx, {
      actor: { type: "user", id: user.id },
      action: "proposal.submitted",
      proposalId,
      versionId: version.id,
      details: { approvalId: approval!.id },
    });

    const proposal = await findProposal(tx, user, proposalId);
    const { companyName } = version;
    return prepareEmails(
      tx,
      { approvalId: approval!.id, proposalId, versionId: version.id },
      "approval_request",
      await findApprovers(tx, proposal, version),
      ({ name }) => approvalRequestEmail({ name, submittedBy: user.name, companyName, url: proposalUrl(proposalId) }),
    );
  });
  return notify(user, emails);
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
      .returning({ id: approvals.id });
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

    const { companyName } = version;
    return prepareEmails(
      tx,
      { approvalId, proposalId, versionId: version.id },
      "approval_decision",
      await tx
        .select({ id: users.id, name: users.name, email: users.email })
        .from(users)
        .where(and(eq(users.id, proposal.ownerId), eq(users.status, "active"))),
      ({ name }) =>
        approvalDecisionEmail({
          name,
          decidedBy: user.name,
          decision,
          hasComment: comment !== null,
          companyName,
          url: proposalUrl(proposalId),
        }),
    );
  });
  return notify(user, emails);
}
