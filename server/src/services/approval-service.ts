import { and, eq, isNull } from "drizzle-orm";
import { db } from "../db/index.js";
import { approvals, proposalVersions, sections } from "../db/schema.js";
import { ConflictError, ForbiddenError, NotFoundError, UnprocessableEntityError } from "../utils/errors/http-error.js";
import type { DecideApprovalRequest } from "../utils/validators.js";
import { logActivity } from "./activity-service.js";
import type { SessionUser } from "./auth-service.js";
import { canApprove } from "./proposal-policy.js";
import { findProposal, latestVersion, lockDraft, touchProposal } from "./proposal-service.js";
import { findBlockers } from "./submission-checks.js";

/** Locks the proposal for editing until an approver decides (FR-15). */
export async function submitProposal(user: SessionUser, proposalId: string) {
  await db.transaction(async (tx) => {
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
  });
}

/** Approves the submission the approver was reading, or returns it with a comment (FR-16). */
export async function decideApproval(
  user: SessionUser,
  proposalId: string,
  { approvalId, decision, comment }: DecideApprovalRequest["body"],
) {
  await db.transaction(async (tx) => {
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
  });
}
