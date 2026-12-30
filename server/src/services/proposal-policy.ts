import type { proposalStatus } from "../db/schema.js";
import type { SessionUser } from "./auth-service.js";

type Owned = { ownerId: string; createdBy: string };
type Status = (typeof proposalStatus.enumValues)[number];

const isApprover = (user: Pick<SessionUser, "role">) => user.role === "approver";

export const canView = (user: SessionUser, proposal: Owned) =>
  isApprover(user) || proposal.ownerId === user.id;

/** Approvers can view a colleague's proposal but not change it. */
export const canEdit = (user: SessionUser, proposal: Owned) => proposal.ownerId === user.id;

/** A returned proposal is revised in place, then submitted again. */
export const isEditable = (status: Status) => status === "draft" || status === "changes_requested";

/** A finished version is never edited. These can be copied into a new one, which needs approval again (FR-18). */
export const canRevise = (status: Status) =>
  status === "approved" || status === "sent" || status === "declined";

/** Sending again gives the client a new link to the same version. */
export const canSend = (status: Status) => status === "approved" || status === "sent";

/** Approved, so it reads exactly as a client would see it. */
export const isFinal = (status: Status) =>
  status === "approved" || status === "sent" || status === "accepted" || status === "declined";

/** Nobody approves their own work, including after a reassignment. */
export const canApprove = (user: Pick<SessionUser, "id" | "role">, proposal: Owned, version: { createdBy: string }) =>
  isApprover(user) && ![proposal.ownerId, proposal.createdBy, version.createdBy].includes(user.id);
