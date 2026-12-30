import { and, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "../db/index.js";
import { approvals, users } from "../db/schema.js";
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
