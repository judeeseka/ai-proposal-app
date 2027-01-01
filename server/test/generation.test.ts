import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { claude, ClaudeError, type ClaudeReply, type ClaudeRequest } from "../src/config/claude.js";
import { activityLogs, generationLogs, generationRuns } from "../src/db/schema.js";
import { generationsSettled } from "../src/services/generation-runner.js";
import { completeIntake, setup } from "./helpers.js";

let t: Awaited<ReturnType<typeof setup>>;
let owner: Awaited<ReturnType<typeof t.signedIn>>;
const ask = vi.mocked(claude.ask);
beforeAll(async () => {
  t = await setup();
});
beforeEach(async () => {
  // A new person each time, because runs are limited per user.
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
const reply = (output: unknown, stopReason = "end_turn"): ClaudeReply => ({
  text: typeof output === "string" ? output : JSON.stringify(output),
  stopReason,
  usage: { inputTokens: 100, outputTokens: 50, cacheReadTokens: 0, cacheCreationTokens: 0 },
});
const label = (relevance: string, ref = "M1", otherClients: string[] = []) => ({
  ref,
  relevance,
  reason: "Because",
  otherClients,
});

async function draft(fields: object = {}) {
  const { id } = (await t.post("/api/proposals", { ...completeIntake, ...fields }, owner.cookie)).body;
  const path = `/api/proposals/${id}`;
  return {
    id: id as string,
    path,
    read: async () => (await t.get(path, owner.cookie)).body.proposal,
    start: (body: object = {}, cookie = owner.cookie) => t.post(`${path}/generate`, body, cookie),
    async run(body: object = {}) {
      const res = await t.post(`${path}/generate`, body, owner.cookie);
      expect(res.status).toBe(202);
      await generationsSettled();
      return this.read();
    },
    paste: (material: string) => t.post(`${path}/materials`, { text: material }, owner.cookie),
    logs: () => t.db.select().from(generationLogs).where(eq(generationLogs.proposalId, id)),
  };
}
const contents = (proposal: { sections: { kind: string; content: string }[] }) =>
  Object.fromEntries(proposal.sections.map((section) => [section.kind, section.content]));

const isOutdated = (proposal: { sections: { outdated: boolean }[] }) => proposal.sections.some((s) => s.outdated);

describe("generating a draft", () => {
  it("saves four sections, logs the call and leaves timeline and pricing alone", async () => {
    ask.mockResolvedValueOnce(reply({ ...text, recommendedApproach: "It costs $9,999." }));
    const p = await draft();
    const result = await p.run();
    expect(result.run.status).toBe("succeeded");
    expect(contents(result)).toEqual({
      introduction: text.introduction,
      project_scope: text.projectScope,
      recommended_approach: "It costs $9,999.",
      deliverables: text.deliverables,
    });
    const warned = result.sections.find((section: { kind: string }) => section.kind === "recommended_approach");
    expect(warned.warnings).toEqual([expect.objectContaining({ code: "price" })]);
    expect(result.version).toMatchObject({ proposedTimeline: "6 weeks", estimatedPricing: "$5,000" });
    expect(isOutdated(result)).toBe(false);

    expect(await p.logs()).toEqual([
      expect.objectContaining({
        kind: "draft",
        model: "claude-sonnet-5-5",
        inputTokens: 100,
        outputTokens: 50,
        stopReason: "end_turn",
        status: "success",
        userId: owner.user.id,
        runId: result.run.id,
      }),
    ]);
    const activity = await t.db.select().from(activityLogs).where(eq(activityLogs.proposalId, p.id));
    expect(activity.map((entry) => entry.action)).toContain("proposal.generation");
  });

  it.each([
    ["bad JSON", reply("{oops")],
    ["an empty section", reply({ ...text, deliverables: " " })],
    ["an overlong section", reply({ ...text, deliverables: "x".repeat(6001) })],
    ["cut-off output", reply(text, "max_tokens")],
  ])("retries once after %s", async (_name, bad) => {
    ask.mockResolvedValueOnce(bad).mockResolvedValueOnce(reply(text));
    const p = await draft();
    expect((await p.run()).run.status).toBe("succeeded");
    expect((await p.logs()).map((log) => log.status).sort()).toEqual(["failure", "success"]);
  });

  it.each(Object.keys(completeIntake))("never calls Claude while %s is empty, even to check material", async (field) => {
    const p = await draft({ [field]: "" });
    await p.paste("The answer might be in here");
    const res = await p.start();
    expect([res.status, res.body.error]).toEqual([422, expect.stringMatching(/^Fill in the [a-z ]+ first\.$/)]);
    await generationsSettled();
    expect(ask).not.toHaveBeenCalled();
    expect((await p.read()).run).toBeNull();
  });

  it("shows Claude's questions beside the section they are about, without blocking anything", async () => {
    const questions = ["Who will use it?", "Who will use it?", "b?", "c?", "d?"];
    ask.mockResolvedValueOnce(
      reply({ ...text, questions: questions.map((question) => ({ section: "projectScope", question })) }),
    );
    const result = await (await draft()).run();
    const warned = result.sections.filter((section: { warnings: object[] }) => section.warnings.length > 0);
    expect(warned).toEqual([
      expect.objectContaining({
        kind: "project_scope",
        content: text.projectScope,
        warnings: ["Who will use it?", "b?", "c?"].map((question) => ({
          code: "clarify",
          message: `Worth clarifying: ${question}`,
        })),
      }),
    ]);
    // They block a submission until the salesperson settles them (FR-14).
    expect(result.blockers).toEqual(warned.map(() => expect.stringContaining("to settle.")));
  });

  it("doesn't accept a marker as an answer", async () => {
    const p = await draft({ projectScope: "[NEEDS INPUT: project scope]" });
    expect((await p.start()).status).toBe(422);
    expect(ask).not.toHaveBeenCalled();
  });

  it("keeps the old draft when a new one fails twice", async () => {
    ask.mockResolvedValueOnce(reply(text)).mockResolvedValue(reply("nope"));
    const p = await draft();
    await p.run();
    expect((await p.start()).status).toBe(409);
    const result = await p.run({ replace: true });
    expect(result.run).toMatchObject({ status: "failed", error: expect.stringContaining("second try") });
    expect(result.run.errorRef).toBeTruthy();
    expect(contents(result).introduction).toBe(text.introduction);
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it("replaces the draft when confirmed, and says when it is out of date", async () => {
    ask.mockResolvedValueOnce(reply(text)).mockResolvedValueOnce(reply({ ...text, introduction: "New, for Acme." }));
    const p = await draft();
    await p.run();
    await t.send("patch", `${p.path}/intake`, owner.cookie, { estimatedPricing: "$7,000" });
    expect(isOutdated(await p.read())).toBe(false); // No section shows the price.
    await t.send("patch", `${p.path}/intake`, owner.cookie, { goalsAndObjectives: "Faster payments" });
    expect(isOutdated(await p.read())).toBe(true);
    const result = await p.run({ replace: true });
    expect([contents(result).introduction, isOutdated(result)]).toEqual(["New, for Acme.", false]);
  });

  it("shows why a call failed, without retrying", async () => {
    ask.mockRejectedValueOnce(new ClaudeError("Claude took too long to respond. Please try again."));
    const p = await draft();
    const result = await p.run();
    expect(result.run).toMatchObject({ status: "failed", error: expect.stringContaining("too long") });
    expect(await p.logs()).toEqual([
      expect.objectContaining({ status: "failure", inputTokens: null, errorRef: result.run.errorRef }),
    ]);

    ask.mockResolvedValueOnce(reply("", "refusal"));
    expect((await p.run()).run.error).toContain("declined");
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("hides unexpected errors", async () => {
    ask.mockRejectedValueOnce(new Error("secret detail"));
    expect((await (await draft()).run()).run.error).toBe("Something went wrong. Please try again.");
  });

  it("refuses a second run and any edit while one is active", async () => {
    let finish: (value: ClaudeReply) => void = () => {};
    ask.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const p = await draft();
    const starts = await Promise.all([p.start(), p.start()]);
    expect(starts.map((res) => res.status).sort()).toEqual([202, 409]);
    expect((await p.read()).run.status).toBe("running");
    expect((await t.send("patch", `${p.path}/intake`, owner.cookie, { clientName: "X" })).status).toBe(409);
    expect((await p.paste("x")).status).toBe(409);
    await vi.waitFor(() => expect(ask).toHaveBeenCalled());
    finish(reply(text));
    await generationsSettled();
    expect((await p.read()).run.status).toBe("succeeded");
  });

  it("recovers from a run cut off by a crash", async () => {
    const p = await draft();
    const { version } = await p.read();
    await t.db.insert(generationRuns).values({
      proposalId: p.id,
      versionId: version.id,
      userId: owner.user.id,
      startedAt: new Date(Date.now() - 4 * 60 * 1000),
    });
    expect((await p.read()).run).toMatchObject({ status: "failed", error: expect.stringContaining("interrupted") });
    ask.mockResolvedValueOnce(reply(text));
    expect((await p.run()).run.status).toBe("succeeded");
  });

  it("is limited to owners, complete intakes and ten runs", async () => {
    const [colleague, approver] = await Promise.all([t.signedIn("salesperson"), t.signedIn("approver")]);
    const p = await draft({ companyName: "", dateOfCall: null });
    expect((await p.start({}, "")).status).toBe(401);
    expect((await p.start({}, colleague.cookie)).status).toBe(404);
    expect((await p.start({}, approver.cookie)).status).toBe(403);
    const incomplete = await p.start();
    expect([incomplete.status, incomplete.body.error]).toEqual([422, "Fill in the company name, date of call first."]);
    for (let i = 0; i < 9; i += 1) await p.start();
    expect((await p.start()).status).toBe(429);
    expect(ask).not.toHaveBeenCalled();
  });
});

describe("supporting material", () => {
  const sent = (call: number) => JSON.parse((ask.mock.calls[call]![0] as ClaudeRequest).prompt);

  it("checks new material once, then uses it when related", async () => {
    ask.mockResolvedValueOnce(reply({ items: [label("related")] })).mockResolvedValue(reply(text));
    const p = await draft();
    await p.paste("Useful notes");
    const result = await p.run();
    expect(result.run.status).toBe("succeeded");
    expect(result.materials[0]).toMatchObject({ relevance: "related", relevanceReason: "Because", kept: null });
    expect(sent(1).material).toEqual([{ ref: "M1", filename: "pasted text", text: "Useful notes" }]);
    expect((await p.logs()).map((log) => log.kind).sort()).toEqual(["draft", "relevance_check"]);

    await p.paste("More notes");
    expect(isOutdated(await p.read())).toBe(true);
    ask.mockResolvedValueOnce(reply({ items: [label("related")] }));
    await p.run({ replace: true });
    expect(sent(2).material).toHaveLength(1);
    expect(sent(3).material).toHaveLength(2);
  });

  it("pauses for a decision, then leaves out what was removed", async () => {
    ask.mockResolvedValueOnce(
      reply({ items: [label("unrelated"), label("related", "M2", ["Globex"]), label("related", "M3")] }),
    );
    const p = await draft();
    for (const note of ["one", "two", "three"]) await p.paste(note);
    const paused = await p.run();
    expect([paused.run.status, paused.sections, ask.mock.calls.length]).toEqual(["needs_review", [], 1]);

    // Still undecided, so it pauses again without another call.
    expect((await p.run()).run.status).toBe("needs_review");
    expect(ask).toHaveBeenCalledTimes(1);

    const [one, two] = paused.materials;
    await t.send("patch", `${p.path}/materials/${one.id}`, owner.cookie, { kept: false });
    await t.send("patch", `${p.path}/materials/${two.id}`, owner.cookie, { kept: true });
    ask.mockResolvedValueOnce(reply(text));
    expect((await p.run()).run.status).toBe("succeeded");
    expect(sent(1).material.map((item: { text: string }) => item.text)).toEqual(["two", "three"]);
  });

  it("retries when the labels don't match the material", async () => {
    ask
      .mockResolvedValueOnce(reply({ items: [label("related", "M9")] }))
      .mockResolvedValueOnce(reply({ items: [label("related")] }))
      .mockResolvedValueOnce(reply(text));
    const p = await draft();
    await p.paste("notes");
    expect((await p.run()).run.status).toBe("succeeded");
  });

  it("reports conflicts between material and the form", async () => {
    const conflict = { field: "estimatedPricing", formValue: "$5,000", materialValue: "$8,000", source: "M1" };
    ask
      .mockResolvedValueOnce(reply({ items: [label("related")] }))
      .mockResolvedValueOnce(reply({ ...text, conflicts: [conflict] }));
    const p = await draft();
    await p.paste("Budget is $8,000");
    const result = await p.run();
    expect(result.conflicts).toEqual([{ ...conflict, source: "pasted text “Budget is $8,000”" }]);
    expect(result.version.estimatedPricing).toBe("$5,000");
  });
});
