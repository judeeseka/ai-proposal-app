import { z } from "zod";
import type { Intake, Material } from "./types";

/** When a field must be filled in. It never blocks saving a draft (FR-4). */
type Need = "generate" | "flagged" | "submit" | "send";

type Field = { name: keyof Intake; label: string; type: "text" | "email" | "date" | "area"; max: number; need: Need };

export const intakeFields: Field[] = [
  { name: "clientName", label: "Client name", type: "text", max: 200, need: "generate" },
  { name: "clientEmail", label: "Client email", type: "email", max: 254, need: "send" },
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
  send: "Needed before you send the proposal.",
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
