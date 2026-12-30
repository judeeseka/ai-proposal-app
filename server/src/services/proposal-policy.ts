import type { proposalStatus } from "../db/schema.js";
import type { SessionUser } from "./auth-service.js";

type Owned = { ownerId: string; createdBy: string };

const isApprover = (user: SessionUser) => user.role === "approver";

export const canView = (user: SessionUser, proposal: Owned) =>
  isApprover(user) || proposal.ownerId === user.id;

/** Approvers can view a colleague's proposal but not change it. */
export const canEdit = (user: SessionUser, proposal: Owned) => proposal.ownerId === user.id;

/** A finished version is never edited. These can be copied into a new one, which needs approval again (FR-18). */
export const canRevise = (status: (typeof proposalStatus.enumValues)[number]) =>
  status === "approved" || status === "sent" || status === "declined";

/** Nobody approves their own work, including after a reassignment. */
export const canApprove = (user: SessionUser, proposal: Owned, version: { createdBy: string }) =>
  isApprover(user) && ![proposal.ownerId, proposal.createdBy, version.createdBy].includes(user.id);
