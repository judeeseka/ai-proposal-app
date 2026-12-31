import { fromOrganization, ORGANIZATION_NAME } from "../config/organization.js";
import { escapeHtml } from "../utils/escape-html.js";

export function inviteEmail(input: { name: string; invitedBy: string; url: string }) {
  const name = escapeHtml(input.name);
  const invitedBy = escapeHtml(input.invitedBy);
  const url = escapeHtml(input.url);
  return {
    senderName: fromOrganization(input.invitedBy),
    subject: `Your invitation to ${ORGANIZATION_NAME} Proposals`,
    html: `<p>Hi ${name},</p>
<p>${invitedBy} has invited you to ${ORGANIZATION_NAME} Proposals, where the team prepares and approves client proposals.</p>
<p><a href="${url}">Set your password</a> to get started. The link works once and expires in 7 days.</p>
<p>If the link doesn't open, copy this address into your browser:<br>${url}</p>
<p>If you weren't expecting this, you can ignore this email.</p>
<p>${ORGANIZATION_NAME}</p>`,
  };
}
