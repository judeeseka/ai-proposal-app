import { and, asc, desc, eq, isNull, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "../db/index.js";
import { approvals, proposals, proposalVersions, users } from "../db/schema.js";
import type { SessionUser } from "./auth-service.js";
import { canApprove } from "./proposal-policy.js";

/** Every submission of one version, newest first. */
export function listApprovals(tx: Db, versionId: string) {
  const submitter = alias(users, "submitter");
  const decider = alias(users, "decider");
  return tx
    .select({
      id: approvals.id,
      submittedBy: submitter.name,
      submittedAt: approvals.submittedAt,
      decision: approvals.decision,
      decidedBy: decider.name,
      decidedAt: approvals.decidedAt,
      comment: approvals.comment,
    })
    .from(approvals)
    .innerJoin(submitter, eq(submitter.id, approvals.submittedBy))
    .leftJoin(decider, eq(decider.id, approvals.decidedBy))
    .where(eq(approvals.versionId, versionId))
    .orderBy(desc(approvals.submittedAt));
}

/** The active approvers who may decide on this version. */
export async function findApprovers(
  tx: Db,
  proposal: { ownerId: string; createdBy: string },
  version: { createdBy: string },
) {
  const approvers = await tx
    .select({ id: users.id, name: users.name, email: users.email, role: users.role })
    .from(users)
    .where(and(eq(users.role, "approver"), eq(users.status, "active")));
  return approvers.filter((user) => canApprove(user, proposal, version));
}

const QUEUE_SIZE = 100;

/** What this approver can decide, longest wait first. The conditions match canApprove. */
export async function listPendingApprovals(tx: Db, user: SessionUser) {
  const rows = await tx
    .select({
      proposalId: proposals.id,
      companyName: proposalVersions.companyName,
      clientName: proposalVersions.clientName,
      versionNumber: proposalVersions.versionNumber,
      ownerName: users.name,
      submittedAt: approvals.submittedAt,
    })
    .from(approvals)
    .innerJoin(proposalVersions, eq(proposalVersions.id, approvals.versionId))
    .innerJoin(proposals, eq(proposals.id, proposalVersions.proposalId))
    .innerJoin(users, eq(users.id, proposals.ownerId))
    .where(
      and(
        isNull(approvals.decision),
        eq(proposalVersions.status, "pending_approval"),
        ne(proposals.ownerId, user.id),
        ne(proposals.createdBy, user.id),
        ne(proposalVersions.createdBy, user.id),
      ),
    )
    .orderBy(asc(approvals.submittedAt), asc(approvals.id))
    .limit(QUEUE_SIZE + 1);
  return { approvals: rows.slice(0, QUEUE_SIZE), hasMore: rows.length > QUEUE_SIZE };
}
