import { viaOrganization } from "../config/organization.js";
import { emailHtml, oneLine } from "./email-layout.js";

type Common = { name: string; companyName: string | null; url: string };

const signIn = "You may need to sign in first.";
const questions = "If you have any questions, feel free to reach out to me.";

export function approvalRequestEmail(input: Common & { submittedBy: string }) {
  const company = oneLine(input.companyName);
  return {
    senderName: oneLine(input.submittedBy),
    subject: `Approval needed: proposal for ${company}`,
    html: emailHtml({
      recipient: input.name,
      opening: `I have submitted the proposal for ${company}, and it needs approval before it can be sent.`,
      linkText: "You can review the proposal here",
      url: input.url,
      closing: [`You can approve it or ask for changes on that page. ${signIn}`, questions, "Looking forward to your review."],
      signedBy: input.submittedBy,
    }),
  };
}

/** Says that there is a comment without repeating it, because it can describe the client's business. */
export function approvalDecisionEmail(
  input: Common & { decidedBy: string; decision: "approved" | "changes_requested"; hasComment: boolean },
) {
  const company = oneLine(input.companyName);
  const approved = input.decision === "approved";
  const next = approved ? "It is ready to send to the client." : "You can revise it and submit it again.";
  return {
    senderName: oneLine(input.decidedBy),
    subject: `${approved ? "Approved" : "Changes requested"}: proposal for ${company}`,
    html: emailHtml({
      recipient: input.name,
      opening: `I have ${approved ? "approved" : "asked for changes to"} your proposal for ${company}.`,
      linkText: "You can open the proposal here",
      url: input.url,
      closing: [`${next}${input.hasComment ? " My comment is on the proposal page." : ""} ${signIn}`, questions],
      signedBy: input.decidedBy,
    }),
  };
}

/** Leaves the client's comment out for the same reason. */
export function clientResponseEmail(
  input: Common & { clientName: string | null; decision: "accepted" | "declined"; hasComment: boolean },
) {
  const company = oneLine(input.companyName);
  return {
    senderName: viaOrganization(input.clientName),
    subject: `${input.decision === "accepted" ? "Accepted" : "Declined"}: proposal for ${company}`,
    html: emailHtml({
      recipient: input.name,
      opening: `${input.clientName ?? "The client"} has ${input.decision} your proposal for ${company}.`,
      linkText: "You can open the proposal here",
      url: input.url,
      closing: [`${input.hasComment ? "Their comment is on the proposal page. " : ""}${signIn}`],
      signedBy: null,
    }),
  };
}
