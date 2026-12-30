import { describe, expect, it } from "vitest";
import { findUnmarkedGap, findWarnings } from "../src/services/draft-checks.js";
import type { Draft, PromptIntake, PromptMaterial } from "../src/services/generation-prompts.js";

const intake: PromptIntake = {
  clientName: "Ngozi Bello",
  companyName: "Acme Foods Ltd",
  dateOfCall: "2026-12-01",
  salespersonName: "Sam",
  clientNeedsSummary: "Invoicing takes 3 days and costs too much.",
  projectScope: "Automate invoices. Launch by 15 March 2027.",
  goalsAndObjectives: "Cut errors.",
  recommendedServices: "An invoicing workflow.",
  proposedTimeline: "4-6 weeks",
  estimatedPricing: "$5,000",
};
const draft: Draft = {
  introduction: "Thank you for the call. We can help Acme Foods cut errors.",
  projectScope: "Invoices.",
  recommendedApproach: "We map, build and test.",
  deliverables: "- A workflow",
  conflicts: [],
};
const item = (extractedText: string, otherClients: string[] = []): PromptMaterial => ({
  filename: null,
  extractedText,
  otherClients,
});
const codes = (text: string, material: PromptMaterial[] = [], overrides: Partial<PromptIntake> = {}) =>
  findWarnings({ ...draft, recommendedApproach: text }, { ...intake, ...overrides }, material).recommendedApproach.map(
    (warning) => warning.code,
  );

describe("findWarnings", () => {
  it("accepts a clean draft", () => {
    expect(Object.values(findWarnings(draft, intake, [])).flat()).toEqual([]);
  });

  it.each([
    "It costs $5k.",
    "It costs 5,000 USD.",
    "It takes four to six weeks.",
    "A 6-week project.",
    "We launch on March 15, 2027.",
    "We launch on 15th of March.",
    "We launch in March 2027.",
    "We spoke on 1 December.",
    "We spoke on 01/12/2026.",
    "Support is available 7 mornings, in 3 stages. You may review 2 of them.",
    "[NEEDS INPUT: company name]",
  ])("accepts what the inputs support: %s", (text) => {
    expect(codes(text)).toEqual([]);
  });

  it.each([
    ["It costs $6,000.", "price"],
    ["It costs £4.5k.", "price"],
    ["It costs 20 thousand naira.", "price"],
    ["It takes 8 weeks.", "date"],
    ["It takes four to nine weeks.", "date"],
    ["We launch on 16 March 2027.", "date"],
    ["We launch in April 2027.", "date"],
    ["We launch on 2027-05-01.", "date"],
    ["Dear {{client_name}}", "placeholder"],
    ["Dear [Client Name]", "placeholder"],
  ])("flags what they don't: %s", (text, code) => {
    expect(codes(text)).toEqual([code]);
  });

  it("accepts figures from material, and flags another client's name", () => {
    const material = [item("Budget £8,000 over 9 weeks", ["Globex", "Acme Foods"])];
    expect(codes("It costs £8,000 over 9 weeks for Acme Foods.", material)).toEqual([]);
    expect(codes("As we did for GLOBEX.", material)).toEqual(["other_client"]);
    expect(codes("Globexial methods.", material)).toEqual([]);
  });

  it("flags an introduction for the wrong company", () => {
    const wrong = findWarnings({ ...draft, introduction: "We can help Globex." }, intake, []);
    expect(wrong.introduction.map((warning) => warning.code)).toEqual(["company"]);
  });
});

describe("missing information", () => {
  const noScope = { ...intake, projectScope: null };
  it("needs a marker when nothing supplies the answer", () => {
    expect(findUnmarkedGap(draft, noScope, [])).toBe("project scope");
    expect(findUnmarkedGap({ ...draft, projectScope: "[NEEDS INPUT: project scope]" }, noScope, [])).toBeUndefined();
    expect(findUnmarkedGap(draft, intake, [])).toBeUndefined();
  });

  it("asks for confirmation when material supplies it", () => {
    expect(findUnmarkedGap(draft, noScope, [item("scope")])).toBeUndefined();
    expect(findWarnings(draft, noScope, [item("scope")]).projectScope[0]?.code).toBe("from_material");
  });
});
