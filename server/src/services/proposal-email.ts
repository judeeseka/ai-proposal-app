import { fromOrganization } from "../config/organization.js";
import { emailHtml, oneLine } from "./email-layout.js";

/** Follows docs/client-email-template.md (FR-20). */
export function proposalEmail(input: {
  clientName: string | null;
  companyName: string | null;
  salespersonName: string | null;
  url: string;
}) {
  return {
    senderName: fromOrganization(input.salespersonName),
    subject: `Proposal for ${oneLine(input.companyName)}`,
    html: emailHtml({
      recipient: input.clientName ?? "there",
      opening:
        "Thanks again for taking the time to speak with us. Based on our conversation, we have put together a customized proposal for your review.",
      linkText: "You can view the proposal here",
      url: input.url,
      closing: [
        "This document outlines the project scope, timeline, pricing details, and recommended approach. The link is private to you and works for 7 days.",
        "If you have any questions or would like to make adjustments, feel free to reach out. We are happy to iterate with you.",
        "Looking forward to hearing your thoughts.",
      ],
      signedBy: input.salespersonName,
    }),
  };
}
