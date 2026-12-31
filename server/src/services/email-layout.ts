import { ORGANIZATION_NAME } from "../config/organization.js";
import { escapeHtml } from "../utils/escape-html.js";

/** Names are free text. A line break doesn't belong in a subject. */
export const oneLine = (value: string | null) => (value ?? "a client").replace(/\s+/g, " ").trim();

type Content = {
  recipient: string;
  opening: string;
  /** The text before the address, such as "You can view the proposal here". */
  linkText: string;
  url: string;
  /** Paragraphs between the link and the sign-off. */
  closing: string[];
  /** Left out when the email isn't from a colleague. */
  signedBy: string | null;
};

// Email apps ignore most CSS that isn't inline.
const bodyStyle = "max-width:600px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#130F07";
const paragraph = (html: string) => `<p style="margin:0 0 16px">${html}</p>`;

/** The structure in docs/client-email-template.md, shared by every email. Takes plain text and escapes it. */
export function emailHtml({ recipient, opening, linkText, url, closing, signedBy }: Content) {
  const link = escapeHtml(url);
  const signature = [signedBy, ORGANIZATION_NAME].filter((line) => line !== null && line !== "").map((line) => escapeHtml(line!));
  return `<div style="${bodyStyle}">
${[
  `Hi ${escapeHtml(recipient)},`,
  escapeHtml(opening),
  `${escapeHtml(linkText)}: <a href="${link}" style="word-break:break-all">${link}</a>`,
  ...closing.map(escapeHtml),
  "Best regards,",
  signature.join("<br>"),
]
  .map(paragraph)
  .join("\n")}
</div>`;
}
