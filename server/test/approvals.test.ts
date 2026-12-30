import { and, asc, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { activityLogs, approvals, proposals, proposalVersions, sectionKind, sections } from "../src/db/schema.js";
import { setup } from "./helpers.js";

type Person = Awaited<ReturnType<typeof t.signedIn>>;
type Status = (typeof proposalVersions.$inferSelect)["status"];

let t: Awaited<ReturnType<typeof setup>>;
let owner: Person;
let approver: Person;
beforeAll(async () => {
  t = await setup();
  approver = await t.signedIn("approver");
});
beforeEach(async () => {
  owner = await t.signedIn("salesperson");
});

const intake = {
  clientName: "Ngozi",
  clientEmail: "ngozi@acme.example",
  companyName: "Acme",
  dateOfCall: "2026-12-01",
  salespersonName: "Sam",
  clientNeedsSummary: "Slow invoicing.",
  proposedTimeline: "6 weeks",
  estimatedPricing: "$5,000",
};

/** A proposal that is ready to submit, without calling Claude. */
async function ready(by: Person = owner) {
  const { id } = (await t.post("/api/proposals", intake, by.cookie)).body as { id: string };
  const [version] = await t.db.select().from(proposalVersions).where(eq(proposalVersions.proposalId, id));
  const versionId = version!.id;
  await t.db
    .insert(sections)
    .values(sectionKind.enumValues.map((kind) => ({ versionId, kind, content: `${kind} for Acme` })));
  const path = `/api/proposals/${id}`;
  const read = async (cookie = by.cookie) => (await t.get(path, cookie)).body.proposal;
  return {
    id,
    path,
    versionId,
    read,
    submit: (cookie = by.cookie) => t.post(`${path}/submit`, {}, cookie),
    decide: async (body: object, cookie = approver.cookie) =>
      t.post(`${path}/decision`, { approvalId: (await read()).approvals[0]?.id ?? crypto.randomUUID(), ...body }, cookie),
    setStatus: (status: Status) =>
      t.db.update(proposalVersions).set({ status }).where(eq(proposalVersions.id, versionId)),
    setSection: (values: Partial<typeof sections.$inferInsert>) =>
      t.db.update(sections).set(values).where(and(eq(sections.versionId, versionId), eq(sections.kind, "introduction"))),
    actions: async () =>
      (
        await t.db.select().from(activityLogs).where(eq(activityLogs.proposalId, id)).orderBy(asc(activityLogs.createdAt))
      ).map((entry) => entry.action),
  };
}

describe("submitting", () => {
  it("locks the proposal until it is decided", async () => {
    const p = await ready();
    expect(await p.read()).toMatchObject({ canEdit: true, blockers: [], hasApprover: true, approvals: [] });
    expect((await p.submit()).status).toBeLessThan(300);

    expect(await p.read()).toMatchObject({
      canEdit: false,
      canRevise: false,
      canApprove: false,
      version: { status: "pending_approval" },
      approvals: [{ submittedBy: owner.user.name, decision: null, decidedBy: null }],
    });
    expect((await p.read(approver.cookie)).canApprove).toBe(true);
    const refused = await Promise.all([
      t.send("patch", `${p.path}/intake`, owner.cookie, { clientName: "X" }),
      t.send("patch", `${p.path}/sections/introduction`, owner.cookie, { content: "X", revision: 1 }),
      t.post(`${p.path}/materials`, { text: "X" }, owner.cookie),
      t.post(`${p.path}/generate`, { replace: true }, owner.cookie),
      t.post(`${p.path}/sections/introduction/regenerate`, {}, owner.cookie),
      t.post(`${p.path}/versions`, {}, owner.cookie),
    ]);
    expect(refused.map((res) => res.status)).toEqual([409, 409, 409, 409, 409, 409]);
    expect(await p.actions()).toContain("proposal.submitted");
  });

  it.each(["clientName", "clientEmail", "companyName", "dateOfCall", "salespersonName", "clientNeedsSummary", "proposedTimeline", "estimatedPricing"])(
    "is blocked while %s is empty",
    async (field) => {
      const p = await ready();
      await t.send("patch", `${p.path}/intake`, owner.cookie, { [field]: "" });
      const { blockers } = await p.read();
      expect(blockers).toHaveLength(1);
      const res = await p.submit();
      expect(res.status).toBe(422);
      expect(res.body.error).toContain(blockers[0]);
      expect((await p.read()).version.status).toBe("draft");
    },
  );

  it.each([
    ["a marker", { content: "Hi [NEEDS INPUT: goals]" }],
    ["a broken marker", { content: "Hi [needs input goals" }],
    ["text waiting for a choice", { candidateContent: "New" }],
  ])("is blocked by %s in a section", async (_name, values) => {
    const p = await ready();
    await p.setSection(values);
    expect((await p.submit()).status).toBe(422);
  });

  it("is blocked by a marker in the pricing or a missing section, but not by a warning", async () => {
    const p = await ready();
    await p.setSection({ warnings: [{ code: "price", message: "Check" }], inputHash: "old" });
    expect((await p.read()).blockers).toEqual([]);
    await t.send("patch", `${p.path}/intake`, owner.cookie, { estimatedPricing: "[NEEDS INPUT: price]" });
    expect((await p.submit()).status).toBe(422);
    await t.send("patch", `${p.path}/intake`, owner.cookie, { estimatedPricing: "$1" });
    await t.db.delete(sections).where(and(eq(sections.versionId, p.versionId), eq(sections.kind, "deliverables")));
    expect((await p.submit()).status).toBe(422);
  });

  it.each<[Status, number]>([
    ["pending_approval", 409],
    ["approved", 409],
    ["sent", 409],
    ["accepted", 409],
    ["declined", 409],
  ])("answers a %s proposal with %i", async (status, expected) => {
    const p = await ready();
    await p.setStatus(status);
    expect((await p.submit()).status).toBe(expected);
  });

  it("is for the owner only, and happens once", async () => {
    const colleague = await t.signedIn("salesperson");
    const p = await ready();
    const statuses = [];
    for (const cookie of ["", colleague.cookie, approver.cookie]) statuses.push((await p.submit(cookie)).status);
    expect(statuses).toEqual([401, 404, 403]);
    const clicks = await Promise.all([p.submit(), p.submit()]);
    expect(clicks.filter((res) => res.status < 300)).toHaveLength(1);
    expect(clicks.filter((res) => res.status === 409)).toHaveLength(1);
    expect((await p.read()).approvals).toHaveLength(1);
  });
});

describe("deciding", () => {
  it("returns a proposal, which is revised in place and approved later", async () => {
    const p = await ready();
    await p.submit();
    expect((await p.decide({ decision: "changes_requested", comment: "  " })).status).toBe(400);
    const first = (await p.read()).approvals[0].id;
    expect((await p.decide({ decision: "changes_requested", comment: " Shorter, please. " })).status).toBeLessThan(300);
    expect(await p.read()).toMatchObject({
      canEdit: true,
      version: { status: "changes_requested", versionNumber: 1 },
      approvals: [{ decision: "changes_requested", comment: "Shorter, please.", decidedBy: approver.user.name }],
    });

    const edit = { content: "Short, for Acme", revision: 1 };
    expect((await t.send("patch", `${p.path}/sections/introduction`, owner.cookie, edit)).status).toBe(204);
    expect((await p.read()).version.status).toBe("changes_requested");
    expect((await p.submit()).status).toBeLessThan(300);

    // A page opened before the resubmission.
    const stale = await p.decide({ approvalId: first, decision: "approved" });
    expect([stale.status, (await p.read()).version.status]).toEqual([409, "pending_approval"]);

    expect((await p.decide({ decision: "approved" })).status).toBeLessThan(300);
    expect(await p.read()).toMatchObject({
      canEdit: false,
      canRevise: true,
      version: { status: "approved" },
      approvals: [{ decision: "approved", comment: null }, { decision: "changes_requested" }],
    });
    const log = await p.actions();
    expect(log).toEqual(expect.arrayContaining(["proposal.changes_requested", "proposal.approved"]));
    const entries = await t.db.select().from(activityLogs).where(eq(activityLogs.proposalId, p.id));
    expect(JSON.stringify(entries)).not.toContain("Shorter");
  });

  it.each<Status>(["draft", "changes_requested", "approved", "sent", "accepted", "declined"])(
    "refuses a %s proposal",
    async (status) => {
      const p = await ready();
      await p.submit();
      await p.setStatus(status);
      expect((await p.decide({ decision: "approved" })).status).toBe(409);
      expect((await p.read()).version.status).toBe(status);
    },
  );

  it("is refused to everyone but an uninvolved approver", async () => {
    const colleague = await t.signedIn("salesperson");
    const p = await ready();
    await p.submit();
    const statuses = [];
    for (const cookie of ["", colleague.cookie, owner.cookie]) {
      statuses.push((await p.decide({ decision: "approved" }, cookie)).status);
    }
    expect(statuses).toEqual([401, 404, 403]);

    const author = await t.signedIn("approver");
    const own = await ready(author);
    await own.submit();
    expect((await own.decide({ decision: "approved" }, author.cookie)).status).toBe(403);
    // Reassigning it doesn't make the author independent.
    await t.db.update(proposals).set({ ownerId: owner.user.id }).where(eq(proposals.id, own.id));
    expect((await own.decide({ decision: "approved" }, author.cookie)).status).toBe(403);
    expect((await own.read()).canApprove).toBe(false);
  });

  it("accepts one of two decisions made together", async () => {
    const second = await t.signedIn("approver");
    const p = await ready();
    await p.submit();
    const answers = await Promise.all([
      p.decide({ decision: "approved" }),
      p.decide({ decision: "changes_requested", comment: "No" }, second.cookie),
    ]);
    expect(answers.filter((res) => res.status < 300)).toHaveLength(1);
    expect(answers.filter((res) => res.status === 409)).toHaveLength(1);
    const rows = await t.db.select().from(approvals).where(eq(approvals.versionId, p.versionId));
    expect(rows.map((row) => row.decision)).toEqual([(await p.read()).version.status]);
  });
});
