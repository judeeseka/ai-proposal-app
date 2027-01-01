import { toast } from "sonner";
import { z } from "zod";
import type { Intake, Material, Notifications, Section, SectionKind } from "./types";

/** When a field must be filled in. It never blocks saving a draft (FR-4). */
type Need = "generate" | "flagged" | "submit" | "address";

type Field = { name: keyof Intake; label: string; type: "text" | "email" | "date" | "area"; max: number; need: Need };

export const intakeFields: Field[] = [
  { name: "clientName", label: "Client name", type: "text", max: 200, need: "generate" },
  { name: "clientEmail", label: "Client email", type: "email", max: 254, need: "address" },
  { name: "companyName", label: "Company name", type: "text", max: 200, need: "generate" },
  { name: "dateOfCall", label: "Date of call", type: "date", max: 10, need: "generate" },
  { name: "salespersonName", label: "Salesperson name", type: "text", max: 200, need: "generate" },
  { name: "clientNeedsSummary", label: "Client needs", type: "area", max: 5000, need: "generate" },
  { name: "projectScope", label: "Project scope", type: "area", max: 5000, need: "flagged" },
  { name: "goalsAndObjectives", label: "Goals and objectives", type: "area", max: 5000, need: "flagged" },
  { name: "recommendedServices", label: "Services or deliverables", type: "area", max: 5000, need: "flagged" },
  { name: "proposedTimeline", label: "Timeline", type: "area", max: 2000, need: "submit" },
  { name: "estimatedPricing", label: "Pricing", type: "area", max: 2000, need: "submit" },
];

export const needHints: Record<Need, string> = {
  generate: "Needed to generate a draft.",
  flagged: "If this is empty, the draft marks it as missing.",
  submit: "Shown in the proposal exactly as written. Needed before you submit it for approval.",
  address: "Where the proposal will be sent. Needed before you submit it for approval.",
};

export const fieldLabels = Object.fromEntries(intakeFields.map(({ name, label }) => [name, label])) as Record<
  keyof Intake,
  string
>;

const text = (name: keyof Intake) => {
  const { label, max } = intakeFields.find((field) => field.name === name)!;
  return z.string().trim().max(max, `${label} can have up to ${max.toLocaleString("en")} characters.`);
};

export const intakeFormSchema = z.object({
  clientName: text("clientName"),
  clientEmail: text("clientEmail").pipe(z.union([z.literal(""), z.email()], "Enter a valid email address.")),
  companyName: text("companyName"),
  dateOfCall: text("dateOfCall"),
  salespersonName: text("salespersonName"),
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

export const sectionFormSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "A section can't be empty.")
    .max(6000, "A section can have up to 6,000 characters."),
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
