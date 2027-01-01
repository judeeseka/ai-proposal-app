import { and, asc, desc, eq, isNull, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "../db/index.js";
import { approvals, emailDeliveries, proposals, proposalVersions, users } from "../db/schema.js";
import type { SessionUser } from "./auth-service.js";
import { canApprove } from "./proposal-policy.js";
import { sendCutoff } from "./send-queries.js";

/** Every submission of one version, newest first. */
export function listApprovals(tx: Db, versionId: string) {
  const submitter = alias(users, "submitter");
  const decider = alias(users, "decider");
  const asked = alias(users, "asked");
  return tx
    .select({
      id: approvals.id,
      submittedBy: submitter.name,
      submittedAt: approvals.submittedAt,
      askedId: approvals.assignedTo,
      askedName: asked.name,
      askedAt: approvals.assignedAt,
      decision: approvals.decision,
      decidedBy: decider.name,
      decidedAt: approvals.decidedAt,
      comment: approvals.comment,
    })
    .from(approvals)
    .innerJoin(submitter, eq(submitter.id, approvals.submittedBy))
    .leftJoin(decider, eq(decider.id, approvals.decidedBy))
    .leftJoin(asked, eq(asked.id, approvals.assignedTo))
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

/** The person told about a decision, unless their account was deactivated. */
export const findOwner = (tx: Db, ownerId: string) =>
  tx
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(and(eq(users.id, ownerId), eq(users.status, "active")));

type Proposal = { ownerId: string; createdBy: string };
type Version = Pick<typeof proposalVersions.$inferSelect, "id" | "status" | "createdBy">;

/**
 * Emails about the latest submission or decision that this user caused and that haven't been sent.
 * Empty once the proposal has moved on, and leaves out people who no longer need the email.
 */
export async function findUnsentEmails(tx: Db, user: SessionUser, proposal: Proposal, version: Version) {
  const [approval] = await tx
    .select()
    .from(approvals)
    .where(eq(approvals.versionId, version.id))
    .orderBy(desc(approvals.submittedAt))
    .limit(1);
  if (!approval || version.status !== (approval.decision ?? "pending_approval")) return null;
  if (user.id !== (approval.decision ? approval.decidedBy : approval.submittedBy)) return null;

  const kind = approval.decision ? "approval_decision" : "approval_request";
  const rows = await tx
    .select()
    .from(emailDeliveries)
    .where(and(eq(emailDeliveries.approvalId, approval.id), eq(emailDeliveries.kind, kind), ne(emailDeliveries.status, "sent")));
  if (rows.length === 0) return null;
  const people = approval.decision
    ? await findOwner(tx, proposal.ownerId)
    : (await findApprovers(tx, proposal, version)).filter(({ id }) => !approval.assignedTo || id === approval.assignedTo);
  const emails = rows.flatMap((row) => {
    const recipient = people.find(({ email }) => email === row.recipient);
    return recipient ? [{ row, recipient, sending: row.status === "pending" && row.createdAt > sendCutoff() }] : [];
  });
  return { approval, emails };
}

const QUEUE_SIZE = 100;

/** What this approver can decide: what they were asked to first, then the longest wait. The conditions match canApprove. */
export async function listPendingApprovals(tx: Db, user: SessionUser) {
  const asked = alias(users, "asked");
  const askedYou = sql<boolean>`coalesce(${approvals.assignedTo} = ${user.id}, false)`;
  const rows = await tx
    .select({
      proposalId: proposals.id,
      companyName: proposalVersions.companyName,
      clientName: proposalVersions.clientName,
      versionNumber: proposalVersions.versionNumber,
      ownerName: users.name,
      submittedAt: approvals.submittedAt,
      /** Null when nobody in particular was asked. */
      askedName: asked.name,
      askedYou,
    })
    .from(approvals)
    .leftJoin(asked, eq(asked.id, approvals.assignedTo))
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
    .orderBy(desc(askedYou), asc(approvals.submittedAt), asc(approvals.id))
    .limit(QUEUE_SIZE + 1);
  return { approvals: rows.slice(0, QUEUE_SIZE), hasMore: rows.length > QUEUE_SIZE };
}
