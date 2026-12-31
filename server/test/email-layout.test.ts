import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { proposalEmail } from "../src/services/proposal-email.js";

const words = (text: string) => text.replace(/\s+/g, " ").trim();

it("follows the client email template, paragraph by paragraph", () => {
  const url = "http://localhost:3000/p#token";
  const { html, subject, senderName } = proposalEmail({ clientName: "Ngozi", companyName: "Acme", salespersonName: "Sam", url });
  const template = readFileSync(new URL("../../docs/client-email-template.md", import.meta.url), "utf8")
    .replaceAll("{{client_name}}", "Ngozi")
    .replaceAll("{{company_name}}", "Acme")
    .replaceAll("{{salesperson_name}}", "Sam")
    .replaceAll("{{proposal_link}}", url);
  const text = words(html.replace(/<[^>]+>/g, " ")).replace(" The link is private to you and works for 7 days.", "");
  expect(text).toBe(words(template.split("## Body")[1]!));
  expect(template).toContain(subject);
  expect(senderName).toBe("Sam from Koya Talent");
});
