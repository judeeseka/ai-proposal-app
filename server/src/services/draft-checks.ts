import type { SectionWarning } from "../db/schema.js";
import { findAmounts, findDates, findDurations, findPrices, sameDate } from "../utils/find-figures.js";
import { type Draft, type DraftSection, draftSections, type PromptIntake, type PromptMaterial } from "./generation-prompts.js";

const asked = "Worth clarifying: ";

/** Claude asks these instead of guessing (FR-8). */
export const toWarnings = (questions: string[]): SectionWarning[] =>
  [...new Set(questions)].slice(0, 3).map((question) => ({ code: "clarify", message: `${asked}${question}` }));

/** What Claude shouldn't ask again. */
export const settledQuestions = (warnings: SectionWarning[]) =>
  warnings.filter(({ code, checked }) => code === "clarify" && checked).map(({ message }) => message.slice(asked.length));

/** Warnings about new text, where anything already settled stays settled if it comes back. */
export function carryChecked(found: SectionWarning[], earlier: SectionWarning[]): SectionWarning[] {
  const settled = earlier.filter(({ checked }) => checked);
  return [...settled, ...found.filter(({ message }) => !settled.some((warning) => warning.message === message))];
}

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
    return warnings;
  };
}

export function findWarnings(draft: Draft, intake: PromptIntake, material: PromptMaterial[]) {
  const check = createSectionCheck(intake, material);
  return Object.fromEntries(
    draftSections.map((name) => [
      name,
      [
        ...check(name, draft[name]),
        ...toWarnings(draft.questions.filter(({ section }) => section === name).map(({ question }) => question)),
      ],
    ]),
  ) as Record<
    DraftSection,
    SectionWarning[]
  >;
}
