import { escapeHtml } from "../utils/escape-html.js";

type Common = { name: string; companyName: string | null; url: string };

/** Names are free text. A line break doesn't belong in a subject. */
export const oneLine = (value: string | null) => (value ?? "a client").replace(/\s+/g, " ").trim();

function email(subject: string, { name, url }: Common, sentence: string, linkText: string) {
  const link = escapeHtml(url);
  return {
    subject,
    html: `<p>Hi ${escapeHtml(name)},</p>
<p>${escapeHtml(sentence)}</p>
<p><a href="${link}">${linkText}</a>. You may need to sign in first.</p>
<p>If the link doesn't open, copy this address into your browser:<br>${link}</p>
<p>Koya Talent</p>`,
  };
}

export function approvalRequestEmail(input: Common & { submittedBy: string }) {
  const company = oneLine(input.companyName);
  return email(
    `Approval needed: proposal for ${company}`,
    input,
    `${input.submittedBy} has submitted the proposal for ${company} and it needs approval before it can be sent.`,
    "Review the proposal",
  );
}

/** Says that there is a comment without repeating it, because it can describe the client's business. */
export function approvalDecisionEmail(
  input: Common & { decidedBy: string; decision: "approved" | "changes_requested"; hasComment: boolean },
) {
  const company = oneLine(input.companyName);
  const approved = input.decision === "approved";
  return email(
    `${approved ? "Approved" : "Changes requested"}: proposal for ${company}`,
    input,
    `${input.decidedBy} ${approved ? "approved" : "asked for changes to"} your proposal for ${company}.${input.hasComment ? " Their comment is on the proposal page." : ""}`,
    "Open the proposal",
  );
}

/** Leaves the client's comment out for the same reason. */
export function clientResponseEmail(
  input: Common & { clientName: string | null; decision: "accepted" | "declined"; hasComment: boolean },
) {
  const company = oneLine(input.companyName);
  const accepted = input.decision === "accepted";
  return email(
    `${accepted ? "Accepted" : "Declined"}: proposal for ${company}`,
    input,
    `${input.clientName ?? "The client"} ${input.decision} your proposal for ${company}.${input.hasComment ? " Their comment is on the proposal page." : ""}`,
    "Open the proposal",
  );
}
