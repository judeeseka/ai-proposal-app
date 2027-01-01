import { toast } from "sonner";
import { z } from "zod";
import { getToday } from "@/lib/format-date";
import type { Intake, Material, NoteIntake, Notifications, Section, SectionKind, Term } from "./types";

/** What the salesperson fills in. Their own name comes from their account. */
export type IntakeField = Exclude<keyof Intake, "salespersonName">;
type Field = { name: IntakeField; label: string; type: "text" | "email" | "date" | "area"; max: number; hint?: string };

const shownAsWritten = "Shown in the proposal exactly as written.";

/** All of them are needed before Claude is asked. None is needed to save a draft (FR-4). */
export const intakeFields: Field[] = [
  { name: "clientName", label: "Client name", type: "text", max: 200 },
  { name: "clientEmail", label: "Client email", type: "email", max: 254, hint: "Where the proposal will be sent." },
  { name: "companyName", label: "Company name", type: "text", max: 200 },
  { name: "dateOfCall", label: "Date of call", type: "date", max: 10 },
  { name: "clientNeedsSummary", label: "Client needs", type: "area", max: 5000 },
  { name: "projectScope", label: "Project scope", type: "area", max: 5000 },
  { name: "goalsAndObjectives", label: "Goals and objectives", type: "area", max: 5000 },
  { name: "recommendedServices", label: "Services or deliverables", type: "area", max: 5000 },
  { name: "proposedTimeline", label: "Timeline", type: "area", max: 2000, hint: shownAsWritten },
  { name: "estimatedPricing", label: "Pricing", type: "area", max: 2000, hint: shownAsWritten },
];

export const fieldLabels = Object.fromEntries(intakeFields.map(({ name, label }) => [name, label])) as Record<
  IntakeField,
  string
>;

const text = (name: IntakeField) => {
  const { label, max } = intakeFields.find((field) => field.name === name)!;
  return z.string().trim().max(max, `${label} can have up to ${max.toLocaleString("en")} characters.`);
};

export const intakeFormSchema = z.object({
  clientName: text("clientName"),
  clientEmail: text("clientEmail").pipe(z.union([z.literal(""), z.email()], "Enter a valid email address.")),
  companyName: text("companyName"),
  dateOfCall: text("dateOfCall").refine((value) => value <= getToday(), "Date of call can't be in the future."),
  clientNeedsSummary: text("clientNeedsSummary"),
  projectScope: text("projectScope"),
  goalsAndObjectives: text("goalsAndObjectives"),
  recommendedServices: text("recommendedServices"),
  proposedTimeline: text("proposedTimeline"),
  estimatedPricing: text("estimatedPricing"),
});

export type IntakeForm = z.infer<typeof intakeFormSchema>;

export const toForm = (intake: Partial<Intake>) =>
  Object.fromEntries(intakeFields.map(({ name }) => [name, intake[name] ?? ""])) as IntakeForm;

/** The same rule as the server: a marker typed into a field is not an answer. */
export const findEmptyFields = (values: IntakeForm) =>
  intakeFields.filter(({ name }) => !values[name] || /\[\s*NEEDS INPUT/i.test(values[name]));

/** Text from a call note, for fields that already hold something else. */
export type Suggestions = Partial<Record<IntakeField, string>>;

/** Fills empty fields from a note. Where a field already says something else, a person chooses. */
export function mergeNote(values: IntakeForm, intake: NoteIntake) {
  const filled: { name: IntakeField; value: string }[] = [];
  const differing: Suggestions = {};
  for (const { name } of intakeFields) {
    const value = intake[name];
    const current = values[name].trim();
    if (!value || value === current) continue;
    if (current) differing[name] = value;
    else filled.push({ name, value });
  }
  return { filled, differing };
}

export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_ITEMS = 10;
export const MAX_ITEM_CHARACTERS = 100_000;

/** The same rules as the server: related material is used unless it names another client. */
export const isUsed = (item: Material) =>
  item.kept ?? (item.relevance === "related" && !item.otherClients?.length);

export const needsDecision = (item: Material) => item.kept === null && item.relevance !== null && !isUsed(item);

/** In template order. */
export const sectionLabels: Record<SectionKind, string> = {
  introduction: "Introduction",
  project_scope: "Project scope",
  recommended_approach: "Recommended approach",
  deliverables: "Deliverables",
};
const sectionOrder = Object.keys(sectionLabels) as SectionKind[];

export const termLabels: Record<Term, string> = { timeline: "Timeline", pricing: "Pricing" };
export const termFields = { timeline: "proposedTimeline", pricing: "estimatedPricing" } as const;
export const missingTerm = (term: Term) => `[NEEDS INPUT: ${term}]`;

export const MAX_SECTION_CHARACTERS = 6000;
/** The same as the intake fields that hold them. */
export const MAX_TERM_CHARACTERS = 2000;

export const contentFormSchema = (max: number) =>
  z.object({
    content: z
      .string()
      .trim()
      .min(1, "A section can't be empty.")
      .max(max, `This section can have up to ${max.toLocaleString("en")} characters.`),
  });

export const instructionFormSchema = z.object({
  instruction: z.string().trim().max(1000, "An instruction can have up to 1,000 characters."),
});

export const decisionFormSchema = z.object({
  comment: z.string().trim().max(2000, "A comment can have up to 2,000 characters."),
});

/** Things worth a second look that don't stop a submission. */
export const findConcerns = (sections: Section[]) =>
  sectionOrder.flatMap((kind) =>
    sections
      .filter((section) => section.kind === kind)
      .flatMap(({ warnings, outdated }) => [
        ...warnings.map(({ message }) => `${sectionLabels[kind]}: ${message}`),
        ...(outdated ? [`${sectionLabels[kind]}: the intake or material changed after this was written.`] : []),
      ]),
  );

/** The change is saved even when an email fails, so this says both. */
export function reportNotifications(done: string, { pending, failed, errorRef }: Notifications) {
  if (failed === 0) return toast.success(pending ? `${done} The email is still on its way.` : done);
  toast.warning(`${done} ${failed === 1 ? "One email" : `${failed} emails`} didn't send. You can resend ${failed === 1 ? "it" : "them"} from this page.`, {
    description: errorRef && `Reference: ${errorRef}`,
  });
}
