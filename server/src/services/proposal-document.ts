import { ORGANIZATION_NAME } from "../config/organization.js";
import type { proposalVersions, SectionKind, sections } from "../db/schema.js";

type Version = Pick<
  typeof proposalVersions.$inferSelect,
  "clientName" | "companyName" | "salespersonName" | "dateOfCall" | "proposedTimeline" | "estimatedPricing"
>;
type Section = Pick<typeof sections.$inferSelect, "kind" | "content">;

/** What the client receives. The web page and the PDF both use it, so they can't differ (FR-19). */
export type ProposalDocument = {
  title: string;
  companyName: string;
  preparedBy: string;
  dateOfCall: string | null;
  parts: { heading: string; texts: { heading?: string; content: string }[] }[];
};

/** The only fixed wording in a proposal. Approvers read it before they approve. */
export const nextSteps = (salespersonName: string | null) =>
  [
    "If you are happy with this proposal, we will send over an agreement to formalize the engagement and start the project. You can reach us with any questions.",
    "Looking forward to working together.",
    ["Warm regards,", salespersonName, ORGANIZATION_NAME].filter(Boolean).join("\n"),
  ].join("\n\n");

/** Copies only what a client may see. Warnings, material and internal comments never belong here. */
export function buildDocument(version: Version, draft: Section[]): ProposalDocument {
  const text = (kind: SectionKind) => draft.find((section) => section.kind === kind)?.content ?? "";
  return {
    title: `Proposal for ${version.clientName ?? ""}`.trim(),
    companyName: version.companyName ?? "",
    preparedBy: version.salespersonName ?? "",
    dateOfCall: version.dateOfCall,
    parts: [
      { heading: "1. Introduction", texts: [{ content: text("introduction") }] },
      {
        heading: "2. Proposed solution",
        texts: [
          { heading: "Project scope", content: text("project_scope") },
          { heading: "Recommended approach", content: text("recommended_approach") },
        ],
      },
      { heading: "3. Deliverables", texts: [{ content: text("deliverables") }] },
      // Straight from the intake (FR-7).
      { heading: "4. Timeline", texts: [{ content: version.proposedTimeline ?? "" }] },
      { heading: "5. Pricing", texts: [{ content: version.estimatedPricing ?? "" }] },
      { heading: "6. Next steps", texts: [{ content: nextSteps(version.salespersonName) }] },
    ],
  };
}
