import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { activityLogs, proposalVersions, type SectionKind, sections } from "../src/db/schema.js";
import { completeIntake, setup } from "./helpers.js";

let t: Awaited<ReturnType<typeof setup>>;
let owner: Awaited<ReturnType<typeof t.signedIn>>;
beforeAll(async () => {
  t = await setup();
});
beforeEach(async () => {
  owner = await t.signedIn("salesperson");
});

/** A proposal that already has a draft, without calling Claude. */
async function drafted(values: Partial<typeof sections.$inferInsert> = {}) {
  const { id } = (await t.post("/api/proposals", completeIntake, owner.cookie)).body as { id: string };
  const [version] = await t.db.select().from(proposalVersions).where(eq(proposalVersions.proposalId, id));
  const kinds: SectionKind[] = ["introduction", "project_scope", "recommended_approach", "deliverables"];
  await t.db
    .insert(sections)
    .values(kinds.map((kind) => ({ versionId: version!.id, kind, content: `${kind} for Acme`, ...values })));
  const path = `/api/proposals/${id}`;
  return {
    id,
    path,
    read: async () => (await t.get(path, owner.cookie)).body.proposal,
    section: async (kind: SectionKind) =>
      (await t.get(path, owner.cookie)).body.proposal.sections.find((s: { kind: string }) => s.kind === kind),
    edit: (kind: string, body: object, cookie = owner.cookie) =>
      t.send("patch", `${path}/sections/${kind}`, cookie, body),
    editTerm: (term: string, body: object, cookie = owner.cookie) => t.send("patch", `${path}/terms/${term}`, cookie, body),
    choose: (kind: string, body: object, cookie = owner.cookie) =>
      t.post(`${path}/sections/${kind}/candidate`, body, cookie),
    setStatus: (status: "approved" | "pending_approval") =>
      t.db.update(proposalVersions).set({ status }).where(eq(proposalVersions.id, version!.id)),
    logged: async (action: string) =>
      t.db.select().from(activityLogs).where(and(eq(activityLogs.proposalId, id), eq(activityLogs.action, action))),
  };
}

describe("editing a section", () => {
  it("changes only that section, checks it again and logs no text", async () => {
    const p = await drafted({ inputHash: "old", warnings: [{ code: "clarify", message: "Worth clarifying: who?" }] });
    expect((await p.edit("project_scope", { content: " Now $9,999. ", revision: 1 })).status).toBe(204);
    const { sections: saved } = await p.read();
    for (const section of saved) {
      expect(section).toMatchObject(
        section.kind === "project_scope"
          ? { content: "Now $9,999.", edited: true, revision: 2, outdated: false }
          : { content: `${section.kind} for Acme`, edited: false, revision: 1, outdated: true },
      );
    }
    expect((await p.section("project_scope")).warnings.map((w: { code: string }) => w.code)).toEqual(["price"]);
    const [entry] = await p.logged("proposal.section_edited");
    expect(entry).toMatchObject({ actorId: owner.user.id, details: { section: "project_scope" } });
  });

  it("refuses a page that is out of date", async () => {
    const p = await drafted();
    await p.edit("introduction", { content: "First", revision: 1 });
    expect((await p.edit("introduction", { content: "Second", revision: 1 })).status).toBe(409);
    expect((await p.section("introduction")).content).toBe("First");
  });

  it.each([
    [{ content: " ", revision: 1 }],
    [{ content: "x".repeat(6001), revision: 1 }],
    [{ content: "a\u0000", revision: 1 }],
    [{ content: "x" }],
  ])("refuses bad input %#", async (body) => {
    expect((await (await drafted()).edit("introduction", body)).status).toBe(400);
  });

  it("is for the owner, a known section and a draft", async () => {
    const [colleague, approver] = await Promise.all([t.signedIn("salesperson"), t.signedIn("approver")]);
    const p = await drafted();
    const body = { content: "x", revision: 1 };
    const statuses = [];
    for (const cookie of ["", colleague.cookie, approver.cookie]) {
      statuses.push((await p.edit("introduction", body, cookie)).status);
    }
    expect(statuses).toEqual([401, 404, 403]);
    expect((await p.edit("pricing", body)).status).toBe(400);
    await p.setStatus("pending_approval");
    expect((await p.edit("introduction", body)).status).toBe(409);
  });
});

describe("editing the timeline or pricing", () => {
  it.each([
    ["timeline", "proposedTimeline", "6 weeks"],
    ["pricing", "estimatedPricing", "$5,000"],
  ])("saves the %s to the intake and leaves the sections current", async (term, field, previous) => {
    const p = await drafted();
    expect((await p.editTerm(term, { content: " New terms ", previous })).status).toBe(204);
    const { version, sections: saved } = await p.read();
    expect(version).toMatchObject({ ...completeIntake, [field]: "New terms" });
    expect(saved.every((s: { outdated: boolean; revision: number }) => !s.outdated && s.revision === 1)).toBe(true);
    expect(await p.logged("proposal.intake_updated")).toEqual([expect.objectContaining({ details: { fields: [field] } })]);
  });

  it.each([
    [{ content: " ", previous: "$5,000" }, 400],
    [{ content: "x".repeat(2001), previous: "$5,000" }, 400],
    [{ content: "x" }, 400],
    [{ content: "x", previous: "$4,000" }, 409],
  ])("refuses %#", async (body, status) => {
    const p = await drafted();
    expect((await p.editTerm("pricing", body)).status).toBe(status);
    expect((await p.read()).version.estimatedPricing).toBe("$5,000");
  });

  it("is for the owner and a draft, and neither can be regenerated", async () => {
    const [colleague, approver] = await Promise.all([t.signedIn("salesperson"), t.signedIn("approver")]);
    const p = await drafted();
    const body = { content: "x", previous: "$5,000" };
    const statuses = [];
    for (const cookie of ["", colleague.cookie, approver.cookie]) statuses.push((await p.editTerm("pricing", body, cookie)).status);
    expect(statuses).toEqual([401, 404, 403]);
    expect((await p.editTerm("deliverables", body)).status).toBe(400);
    for (const term of ["timeline", "pricing"]) {
      expect((await t.post(`${p.path}/sections/${term}/regenerate`, {}, owner.cookie)).status).toBe(400);
    }
    await p.setStatus("pending_approval");
    expect((await p.editTerm("pricing", body)).status).toBe(409);
  });
});

describe("choosing between texts", () => {
  const candidate = {
    candidateContent: "New text",
    candidateWarnings: [{ code: "price", message: "Check" }],
    candidateInputHash: "then",
  };

  it("keeps the new text with its warnings", async () => {
    const p = await drafted({ ...candidate, edited: true });
    expect((await p.choose("deliverables", { choice: "keep", revision: 1 })).status).toBe(204);
    expect(await p.section("deliverables")).toMatchObject({
      content: "New text",
      warnings: candidate.candidateWarnings,
      candidateContent: null,
      edited: false,
      outdated: true,
    });
    expect((await p.section("introduction")).candidateContent).toBe("New text");
    expect(await p.logged("proposal.candidate_kept")).toHaveLength(1);
  });

  it("discards the new text, and blocks editing until then", async () => {
    const p = await drafted(candidate);
    expect((await p.edit("deliverables", { content: "x", revision: 1 })).status).toBe(409);
    expect((await p.choose("deliverables", { choice: "discard", revision: 1 })).status).toBe(204);
    expect(await p.section("deliverables")).toMatchObject({
      content: "deliverables for Acme",
      warnings: [],
      candidateContent: null,
    });
    expect((await p.choose("deliverables", { choice: "keep", revision: 2 })).status).toBe(409);
  });

  it("refuses a page that is out of date, a colleague and a bad choice", async () => {
    const colleague = await t.signedIn("salesperson");
    const p = await drafted({ ...candidate, revision: 3 });
    expect((await p.choose("deliverables", { choice: "keep", revision: 2 })).status).toBe(409);
    expect((await p.choose("deliverables", { choice: "keep", revision: 3 }, colleague.cookie)).status).toBe(404);
    expect((await p.choose("deliverables", { choice: "both", revision: 3 })).status).toBe(400);
  });
});
