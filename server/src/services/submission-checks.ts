import { type Conflict, type proposalVersions, type SectionKind, sectionKind, type sections } from "../db/schema.js";

type Version = typeof proposalVersions.$inferSelect;
type Section = Pick<typeof sections.$inferSelect, "kind" | "content" | "candidateContent" | "warnings" | "inputHash">;

const sectionLabels: Record<SectionKind, string> = {
  introduction: "Introduction",
  project_scope: "Project scope",
  recommended_approach: "Recommended approach",
  deliverables: "Deliverables",
};

/** Claude is never asked to write around a gap, and a proposal is never submitted with one (FR-8, FR-14). */
const required = {
  clientName: "Client name",
  clientEmail: "Client email",
  companyName: "Company name",
  dateOfCall: "Date of call",
  clientNeedsSummary: "Client needs",
  projectScope: "Project scope",
  goalsAndObjectives: "Goals and objectives",
  recommendedServices: "Services or deliverables",
  proposedTimeline: "Timeline",
  estimatedPricing: "Pricing",
} as const;

function warningsIn(label: string, { warnings, ...section }: Section, currentHash: string) {
  const open = warnings.filter(({ checked }) => !checked).length;
  return [
    ...(open > 0 ? [`${label} has ${count(open, "warning")} to settle.`] : []),
    ...(isOutdated(section, currentHash) ? [`${label} was written before the intake or material changed.`] : []),
  ];
}

/** Looser than the check on Claude's output: a marker someone half-edited still counts. */
const hasMarker = (text: string) => /\[\s*NEEDS INPUT/i.test(text);

/** Intake fields with no answer. One can be cleared after the draft is written, so check before every use. */
export const findEmptyFields = (version: Version) =>
  Object.entries(required).flatMap(([key, label]) => {
    const value = version[key as keyof typeof required];
    return !value || hasMarker(value) ? [{ label, marked: !!value }] : [];
  });

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** The intake or material changed after this text was written, and nobody has confirmed it since. */
export const isOutdated = ({ inputHash }: Pick<Section, "inputHash">, currentHash: string) =>
  inputHash !== null && inputHash !== currentHash;

/** What must be settled before a proposal can be submitted, so an approver isn't left to do it (FR-14). */
export function findBlockers(version: Version, draft: Section[], conflicts: Conflict[], currentHash: string) {
  const open = conflicts.filter(({ checked }) => !checked).length;
  return [
    ...sectionKind.enumValues.flatMap((kind) => {
      const label = sectionLabels[kind];
      const section = draft.find((item) => item.kind === kind);
      if (!section?.content.trim()) return [`${label} hasn't been written yet.`];
      return [
        ...(hasMarker(section.content) ? [`${label} is missing information. Look for the highlighted marker.`] : []),
        ...(section.candidateContent !== null ? [`${label} has new text. Keep it or keep the current text.`] : []),
        ...warningsIn(label, section, currentHash),
      ];
    }),
    ...(open > 0 ? [`Supporting material disagrees with the intake in ${count(open, "place")}. Check each one.`] : []),
    ...findEmptyFields(version).map(({ label, marked }) =>
      marked ? `${label} still has a missing-information marker in the intake.` : `${label} is empty in the intake.`,
    ),
  ];
}
