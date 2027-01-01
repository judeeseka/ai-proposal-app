import type { ActivityEntry, ActivityFilter } from "./types";

export const filterLabels: Record<ActivityFilter, string> = {
  all: "All",
  proposals: "Proposals",
  accounts: "Accounts",
  failures: "Failures",
};

/** Ignores an address that names no real filter. */
export const toFilter = (value: string | null): ActivityFilter =>
  value && Object.hasOwn(filterLabels, value) ? (value as ActivityFilter) : "all";

const actions: Record<string, string> = {
  "proposal.note_read": "Read a call note",
  "proposal.created": "Created the proposal",
  "proposal.intake_updated": "Updated the intake",
  "proposal.material_added": "Added supporting material",
  "proposal.material_kept": "Kept supporting material",
  "proposal.material_removed": "Left out supporting material",
  "proposal.material_deleted": "Deleted supporting material",
  "proposal.generation_started": "Started generating the draft",
  "proposal.generation": "Generated the draft",
  "proposal.section_edited": "Edited a section",
  "proposal.warning_checked": "Marked a warning as checked",
  "proposal.candidate_kept": "Kept the new text",
  "proposal.candidate_discarded": "Kept the current text",
  "proposal.submitted": "Submitted for approval",
  "proposal.approver_asked": "Asked another approver",
  "proposal.approval_request_email": "Emailed an approver",
  "proposal.approved": "Approved the proposal",
  "proposal.changes_requested": "Requested changes",
  "proposal.approval_decision_email": "Emailed the decision to the owner",
  "proposal.version_created": "Created a new version",
  "proposal.email": "Emailed the proposal to the client",
  "proposal.sent": "Marked as sent",
  "proposal.link_ended": "Ended the client's link",
  "proposal.accepted": "Accepted the proposal",
  "proposal.declined": "Declined the proposal",
  "proposal.client_response_email": "Emailed the client's answer to the owner",
  "proposal.pdf": "Created the PDF",
  "user.seeded": "Created the first approver",
  "user.invited": "Invited a user",
  "user.invite_email": "Emailed an invite",
  "user.invite_reissued": "Created a new invite link",
  "user.invite_accepted": "Accepted their invite",
  "user.password_reset": "Reset their password",
  "user.reset_link_created": "Created a password reset link",
  "user.deactivated": "Deactivated a user",
  "user.reactivated": "Reactivated a user",
  "auth.login": "Signed in",
  "auth.logout": "Signed out",
};

/** "proposal.link_ended" becomes "Link ended", for an action added later without wording here. */
function readable(action: string) {
  const words = action.slice(action.indexOf(".") + 1).replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const sections = {
  introduction: "Introduction",
  project_scope: "Project scope",
  recommended_approach: "Recommended approach",
  deliverables: "Deliverables",
};

export function describeAction({ action, section, result }: ActivityEntry) {
  if (action === "proposal.generation" && result === "needs_review") return "Paused to review supporting material";
  if (section && action === "proposal.generation_started") return `Started regenerating: ${sections[section]}`;
  if (section && action === "proposal.generation") return `Regenerated: ${sections[section]}`;
  const label = actions[action] ?? readable(action);
  return section ? `${label}: ${sections[section]}` : label;
}

export const describeActor = ({ actorType, actorName }: ActivityEntry) =>
  actorType === "client" ? "Client" : (actorName ?? "System");
