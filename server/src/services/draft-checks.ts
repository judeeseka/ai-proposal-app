import type { SectionWarning } from "../db/schema.js";
import { findAmounts, findDates, findDurations, findPrices, sameDate } from "../utils/find-figures.js";
import { type Draft, type DraftSection, draftSections, gaps, type PromptIntake, type PromptMaterial } from "./generation-prompts.js";

export const hasMarker = (text: string) => /\[NEEDS INPUT:[^\]]+\]/.test(text);

/** A missing answer with no marker and no material behind it must be invented, so the draft is unusable (FR-8). */
export const findUnmarkedGap = (draft: Partial<Pick<Draft, DraftSection>>, intake: PromptIntake, material: PromptMaterial[]) =>
  material.length === 0
    ? gaps.find(({ field, section }) => {
        const text = draft[section];
        return !intake[field] && text !== undefined && !hasMarker(text);
      })?.label
    : undefined;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Matches whole words, ignoring case and line breaks. */
const mentions = (text: string, name: string) =>
  new RegExp(String.raw`(?<![\p{L}\p{N}])${name.trim().split(/\s+/).map(escape).join(String.raw`\s+`)}(?![\p{L}\p{N}])`, "iu").test(text);

const withoutSuffix = (company: string) =>
  company.replace(/[\s,]+(?:ltd|limited|inc|llc|plc|corp|corporation|gmbh)\.?$/i, "").trim() || company;

const unique = (items: string[]) => [...new Set(items)];

/**
 * Returns a check for one section's text. It finds things a person should look at, and none of
 * them stops the text from being saved (FR-10b).
 */
export function createSectionCheck(intake: PromptIntake, material: PromptMaterial[]) {
  const source = [...Object.values(intake).filter((value) => typeof value === "string"), ...material.map((m) => m.extractedText)].join("\n");
  const amounts = findAmounts(source);
  const durations = new Set(findDurations(source).flatMap((found) => found.value));
  const dates = findDates(source).flatMap((found) => found.value);
  const company = withoutSuffix(intake.companyName ?? "");
  const client = `${intake.companyName} ${intake.clientName}`;
  const otherClients = unique(material.flatMap((item) => item.otherClients ?? [])).filter((name) => !mentions(client, name));

  return (section: DraftSection, text: string): SectionWarning[] => {
    const warnings: SectionWarning[] = [];
    const warn = (code: string, found: string[], message: (list: string) => string) => {
      if (found.length > 0) warnings.push({ code, message: message(unique(found).join(", ")) });
    };

    warn(
      "price",
      findPrices(text).filter(({ value }) => !amounts.has(value)).map((found) => found.text),
      (list) => `These prices aren't in the intake or material: ${list}.`,
    );
    warn(
      "date",
      [
        ...findDates(text).filter(({ value }) => !value.some((found) => dates.some((known) => sameDate(found, known)))),
        ...findDurations(text).filter(({ value }) => !value.every((found) => durations.has(found))),
      ].map((found) => found.text),
      (list) => `These dates or durations aren't in the intake or material: ${list}.`,
    );
    warn(
      "other_client",
      otherClients.filter((name) => mentions(text, name)),
      (list) => `This names another client: ${list}.`,
    );
    warn(
      "placeholder",
      text.match(/\{\{[^}]*\}\}|\[(?!NEEDS INPUT:)[^\]\n]*\b(?:name|date|company|client|insert|tbd)\b[^\]\n]*\]/gi) ?? [],
      (list) => `Template placeholders were left in: ${list}.`,
    );
    if (section === "introduction" && company && !mentions(text, company)) {
      warnings.push({ code: "company", message: `The introduction doesn't mention ${intake.companyName}.` });
    }
    for (const gap of gaps) {
      if (gap.section === section && !intake[gap.field] && !hasMarker(text)) {
        warnings.push({
          code: "from_material",
          message: `The intake form has no ${gap.label}, so this text came from somewhere else. Please confirm it.`,
        });
      }
    }
    return warnings;
  };
}

export function findWarnings(draft: Draft, intake: PromptIntake, material: PromptMaterial[]) {
  const check = createSectionCheck(intake, material);
  return Object.fromEntries(draftSections.map((name) => [name, check(name, draft[name])])) as Record<
    DraftSection,
    SectionWarning[]
  >;
}
