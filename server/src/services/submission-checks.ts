import { type proposalVersions, type SectionKind, sectionKind, type sections } from "../db/schema.js";

type Version = typeof proposalVersions.$inferSelect;
type Section = Pick<typeof sections.$inferSelect, "kind" | "content" | "candidateContent">;

const sectionLabels: Record<SectionKind, string> = {
  introduction: "Introduction",
  project_scope: "Project scope",
  recommended_approach: "Recommended approach",
  deliverables: "Deliverables",
};

/** Anything here can be cleared after the draft is written, so check it again. */
const required = {
  clientName: "Client name",
  clientEmail: "Client email",
  companyName: "Company name",
  dateOfCall: "Date of call",
  salespersonName: "Salesperson name",
  clientNeedsSummary: "Client needs",
  proposedTimeline: "Timeline",
  estimatedPricing: "Pricing",
} as const;

/** Looser than the check on Claude's output: a marker someone half-edited still counts. */
const hasMarker = (text: string) => /\[\s*NEEDS INPUT/i.test(text);

/** What must be settled before a proposal can be submitted (FR-14). */
export function findBlockers(version: Version, draft: Section[]) {
  return [
    ...sectionKind.enumValues.flatMap((kind) => {
      const label = sectionLabels[kind];
      const section = draft.find((item) => item.kind === kind);
      if (!section?.content.trim()) return [`${label} hasn't been written yet.`];
      return [
        ...(hasMarker(section.content) ? [`${label} is missing information. Look for the highlighted marker.`] : []),
        ...(section.candidateContent !== null ? [`${label} has new text. Keep it or keep the current text.`] : []),
      ];
    }),
    ...Object.entries(required).flatMap(([key, label]) => {
      const value = version[key as keyof typeof required];
      if (!value) return [`${label} is empty in the intake.`];
      return hasMarker(value) ? [`${label} still has a missing-information marker in the intake.`] : [];
    }),
  ];
}
