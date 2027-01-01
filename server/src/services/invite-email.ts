import { ORGANIZATION_NAME } from "../config/organization.js";
import { emailHtml, oneLine } from "./email-layout.js";

export function inviteEmail(input: { name: string; invitedBy: string; url: string }) {
  return {
    senderName: oneLine(input.invitedBy),
    // Ensend's spam filter stopped "Your invitation to ...".
    subject: `${oneLine(input.invitedBy)} added you to ${ORGANIZATION_NAME} Proposals`,
    html: emailHtml({
      recipient: input.name,
      opening: `I have invited you to ${ORGANIZATION_NAME} Proposals, where our team prepares and approves client proposals.`,
      linkText: "You can set your password here",
      url: input.url,
      closing: [
        "The link works once and expires in 7 days.",
        "If you have any questions, feel free to reach out to me. If you weren't expecting this, you can ignore this email.",
      ],
      signedBy: input.invitedBy,
    }),
  };
}
