import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { claude, ClaudeError, type ClaudeReply } from "../src/config/claude.js";
import { generationLogs } from "../src/db/schema.js";
import { generationsSettled } from "../src/services/generation-runner.js";
import { completeIntake, setup } from "./helpers.js";

let t: Awaited<ReturnType<typeof setup>>;
let owner: Awaited<ReturnType<typeof t.signedIn>>;
const ask = vi.mocked(claude.ask);
beforeAll(async () => {
  t = await setup();
});
beforeEach(async () => {
  owner = await t.signedIn("salesperson");
  ask.mockReset();
});

const text = {
  introduction: "Thank you. We can help Acme.",
  projectScope: "Invoices.",
  recommendedApproach: "Map, build, test.",
  deliverables: "- A workflow",
  conflicts: [],
  questions: [],
};
const reply = (output: unknown): ClaudeReply => ({
  text: JSON.stringify(output),
  stopReason: "end_turn",
  usage: { inputTokens: 100, outputTokens: 50, cacheReadTokens: 0, cacheCreationTokens: 0 },
});
const rewrite = (content: string, conflicts: object[] = [], questions: string[] = []) =>
  reply({ text: content, conflicts, questions });
const sent = (call: number) => JSON.parse(ask.mock.calls[call]![0].prompt);

type Section = { kind: string; content: string; candidateContent: string | null; candidateWarnings: { code: string }[]; revision: number };
type Proposal = { sections: Section[]; run: Record<string, unknown>; materials: { id: string }[]; conflicts: object[] };
const find = (proposal: Proposal, kind: string) => proposal.sections.find((section) => section.kind === kind)!;

async function drafted(fields: object = {}, output: object = text) {
  const { id } = (await t.post("/api/proposals", { ...completeIntake, ...fields }, owner.cookie)).body as { id: string };
  const path = `/api/proposals/${id}`;
  const read = async (): Promise<Proposal> => (await t.get(path, owner.cookie)).body.proposal;
  ask.mockResolvedValueOnce(reply(output));
  await t.post(`${path}/generate`, {}, owner.cookie);
  await generationsSettled();
  ask.mockClear();
  const start = (kind: string, body: object = {}, cookie = owner.cookie) =>
    t.post(`${path}/sections/${kind}/regenerate`, body, cookie);
  return {
    id,
    path,
    read,
    start,
    async run(kind: string, body: object = {}) {
      expect((await start(kind, body)).status).toBe(202);
      await generationsSettled();
      return read();
    },
  };
}

it("offers new text for one section and changes nothing else", async () => {
  const p = await drafted();
  const before = await p.read();
  ask.mockResolvedValueOnce(rewrite("Shorter, for $9,999."));
  const after = await p.run("recommended_approach", { instruction: " Make it shorter. " });

  expect(find(after, "recommended_approach")).toMatchObject({
    content: text.recommendedApproach,
    candidateContent: "Shorter, for $9,999.",
    candidateWarnings: [expect.objectContaining({ code: "price" })],
  });
  const others = (proposal: Proposal) => proposal.sections.filter(({ kind }) => kind !== "recommended_approach");
  expect(others(after)).toEqual(others(before));

  expect(sent(0)).toMatchObject({
    section: "recommendedApproach",
    instruction: "Make it shorter.",
    currentText: { introduction: text.introduction, recommendedApproach: text.recommendedApproach },
  });
  const logs = await t.db.select().from(generationLogs).where(eq(generationLogs.proposalId, p.id));
  expect(logs.find((log) => log.kind === "regeneration")).toMatchObject({
    section: "recommended_approach",
    status: "success",
    inputTokens: 100,
    userId: owner.user.id,
  });
});

it("keeps the current text and the instruction when it fails", async () => {
  const p = await drafted();
  ask.mockRejectedValueOnce(new ClaudeError("Claude took too long to respond. Please try again."));
  const result = await p.run("introduction", { instruction: "Warmer" });
  expect(result.run).toMatchObject({ status: "failed", section: "introduction", instruction: "Warmer" });
  expect(find(result, "introduction")).toMatchObject({ content: text.introduction, candidateContent: null, revision: 1 });
});

it("replaces a waiting candidate, and a full draft clears it", async () => {
  const p = await drafted();
  ask.mockResolvedValueOnce(rewrite("One")).mockResolvedValueOnce(rewrite("Two")).mockResolvedValueOnce(reply(text));
  await p.run("deliverables");
  expect(find(await p.run("deliverables"), "deliverables").candidateContent).toBe("Two");
  await t.post(`${p.path}/generate`, { replace: true }, owner.cookie);
  await generationsSettled();
  expect(find(await p.read(), "deliverables")).toMatchObject({ candidateContent: null, revision: 4 });
});

it("keeps Claude's questions with the new text", async () => {
  const p = await drafted();
  ask.mockResolvedValueOnce(rewrite("Invoices only.", [], ["Is payroll out of scope?"]));
  const section = find(await p.run("project_scope"), "project_scope");
  expect(section.candidateWarnings).toEqual([
    { code: "clarify", message: "Worth clarifying: Is payroll out of scope?" },
  ]);
});

it("never calls Claude once an intake field has been cleared", async () => {
  const p = await drafted();
  await t.send("patch", `${p.path}/intake`, owner.cookie, { projectScope: "" });
  const res = await p.start("introduction", { instruction: "Warmer" });
  expect([res.status, res.body.error]).toEqual([422, "Fill in the project scope first."]);
  expect(ask).not.toHaveBeenCalled();
});

it("checks new material first, and flags a conflict beside the new text", async () => {
  const p = await drafted();
  await t.post(`${p.path}/materials`, { text: "Scope is payroll" }, owner.cookie);
  const label = { ref: "M1", relevance: "unrelated", reason: "Because", otherClients: [] };
  ask.mockResolvedValueOnce(reply({ items: [label] }));
  const paused = await p.run("project_scope");
  expect(paused.run.status).toBe("needs_review");

  await t.send("patch", `${p.path}/materials/${paused.materials[0]!.id}`, owner.cookie, { kept: true });
  const conflict = { field: "projectScope", formValue: "Invoices", materialValue: "Payroll", source: "M1" };
  ask.mockResolvedValueOnce(rewrite("Invoices.", [conflict]));
  const result = await p.run("project_scope");
  expect(find(result, "project_scope").candidateWarnings).toEqual([
    { code: "conflict", message: expect.stringContaining("“Payroll” in pasted text “Scope is payroll”") },
  ]);
  expect(result.conflicts).toEqual([]);
});

it("needs the owner, an existing draft and a short instruction", async () => {
  const [colleague, approver] = await Promise.all([t.signedIn("salesperson"), t.signedIn("approver")]);
  const p = await drafted();
  const statuses = [];
  for (const cookie of ["", colleague.cookie, approver.cookie]) {
    statuses.push((await p.start("introduction", {}, cookie)).status);
  }
  expect(statuses).toEqual([401, 404, 403]);
  expect((await p.start("introduction", { instruction: "x".repeat(1001) })).status).toBe(400);
  expect((await p.start("pricing")).status).toBe(400);

  const { id } = (await t.post("/api/proposals", completeIntake, owner.cookie)).body;
  expect((await t.post(`/api/proposals/${id}/sections/introduction/regenerate`, {}, owner.cookie)).status).toBe(409);
  expect(ask).not.toHaveBeenCalled();
});

it("keeps settled warnings settled through an edit, a rewrite and a new draft, and tells Claude", async () => {
  const question = "Is payroll out of scope?";
  const conflict = { field: "estimatedPricing", formValue: "$5,000", materialValue: "$8,000", source: "the budget" };
  const output = {
    ...text,
    projectScope: "Invoices for $9,999.",
    conflicts: [conflict],
    questions: [{ section: "projectScope", question }],
  };
  const p = await drafted({}, output);
  const path = `${p.path}/sections/project_scope`;
  const scope = async () => {
    const { warnings, candidateWarnings, revision } = find(await p.read(), "project_scope") as Section & { warnings: { message: string; checked?: boolean }[] };
    return { warnings, candidateWarnings, revision };
  };
  const { warnings } = await scope();
  expect(warnings).toHaveLength(2);
  for (const { message } of warnings) {
    await t.post(`${path}/check`, { warning: message, revision: (await scope()).revision }, owner.cookie);
  }
  const [reported] = (await p.read()).conflicts;
  await t.post(`${p.path}/conflicts/check`, reported!, owner.cookie);
  const settled = warnings.map((warning) => ({ ...warning, checked: true }));

  await t.send("patch", path, owner.cookie, { content: "Still $9,999.", revision: (await scope()).revision });
  expect((await scope()).warnings).toEqual(expect.arrayContaining(settled));

  ask.mockResolvedValueOnce(rewrite("Now $9,999 or $1,234.", [], [question]));
  await p.run("project_scope");
  expect(sent(0).settledQuestions).toEqual([question]);
  const { candidateWarnings } = await scope();
  expect(candidateWarnings.filter((warning) => !("checked" in warning))).toEqual([
    { code: "price", message: expect.stringContaining("$1,234") },
  ]);
  expect(candidateWarnings).toEqual(expect.arrayContaining(settled));

  ask.mockResolvedValueOnce(reply(output));
  await t.post(`${p.path}/generate`, { replace: true }, owner.cookie);
  await generationsSettled();
  expect(sent(1).settledQuestions).toEqual([question]);
  const after = await p.read();
  expect((await scope()).warnings).toEqual(expect.arrayContaining(settled));
  expect((await scope()).warnings).toHaveLength(2);
  expect(after.conflicts).toEqual([{ ...reported, checked: true }]);
});
