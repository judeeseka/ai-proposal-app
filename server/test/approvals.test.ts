import { and, asc, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { EmailError } from "../src/config/mailer.js";
import {
  activityLogs,
  approvals,
  emailDeliveries,
  proposals,
  proposalVersions,
  sectionKind,
  sections,
  users,
} from "../src/db/schema.js";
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
    expect((await p.submit()).status).toBe(200);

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
    expect((await p.decide({ decision: "changes_requested", comment: " Shorter, please. " })).status).toBe(200);
    expect(await p.read()).toMatchObject({
      canEdit: true,
      version: { status: "changes_requested", versionNumber: 1 },
      approvals: [{ decision: "changes_requested", comment: "Shorter, please.", decidedBy: approver.user.name }],
    });

    const edit = { content: "Short, for Acme", revision: 1 };
    expect((await t.send("patch", `${p.path}/sections/introduction`, owner.cookie, edit)).status).toBe(204);
    expect((await p.read()).version.status).toBe("changes_requested");
    expect((await p.submit()).status).toBe(200);

    // A page opened before the resubmission.
    const stale = await p.decide({ approvalId: first, decision: "approved" });
    expect([stale.status, (await p.read()).version.status]).toEqual([409, "pending_approval"]);

    expect((await p.decide({ decision: "approved" })).status).toBe(200);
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

describe("emails", () => {
  /** Only what this proposal sent: approvers made by other tests are recipients too. */
  const about = (id: string) => t.sent.filter((message) => message.html.includes(id));
  const deliveries = (versionId: string) =>
    t.db
      .select({ delivery: emailDeliveries })
      .from(emailDeliveries)
      .innerJoin(approvals, eq(approvals.id, emailDeliveries.approvalId))
      .where(eq(approvals.versionId, versionId))
      .then((rows) => rows.map((row) => row.delivery));

  it("tells every active approver who can decide, once, then the owner", async () => {
    const author = await t.signedIn("approver");
    const inactive = await t.createUser("approver", "deactivated");
    const p = await ready(author);
    await t.send("patch", `${p.path}/intake`, author.cookie, { companyName: "<b>Acme</b>\n& Co" });
    const clicks = await Promise.all([p.submit(), p.submit()]);

    const requests = about(p.id);
    const addresses = requests.map((message) => message.to.address);
    expect(addresses).toContain(approver.user.email);
    expect(addresses).not.toContain(author.user.email);
    expect(addresses).not.toContain(inactive.email);
    expect(new Set(addresses).size).toBe(addresses.length);
    expect(clicks.find((res) => res.status === 200)!.body).toEqual({
      notifications: { sent: addresses.length, pending: 0, failed: 0, errorRef: null },
    });
    expect(requests[0]!.senderName).toBe(author.user.name);
    expect(requests[0]!.replyTo).toBe(author.user.email);
    expect(requests[0]!.html).toContain(`${author.user.name}<br>Koya Talent`);
    expect(requests[0]!.subject).toBe("Approval needed: proposal for <b>Acme</b> & Co");
    expect(requests[0]!.html).toContain("&lt;b&gt;Acme&lt;/b&gt; &amp; Co");
    expect(requests[0]!.html).toContain(`href="http://localhost:3000/dashboard/proposals/${p.id}"`);
    expect(new Set(requests.map((message) => message.idempotencyKey)).size).toBe(requests.length);

    await p.decide({ decision: "changes_requested", comment: "Secret remark" });
    const decision = about(p.id).slice(requests.length);
    expect(decision.map((message) => message.to.address)).toEqual([author.user.email]);
    expect(decision[0]!.senderName).toBe(approver.user.name);
    expect(decision[0]!.replyTo).toBe(approver.user.email);
    expect(decision[0]!.html).toContain(`${approver.user.name}<br>Koya Talent`);
    expect(decision[0]!.subject).toContain("Changes requested");
    expect(decision[0]!.html).not.toContain("Secret remark");
    expect((await deliveries(p.versionId)).every((row) => row.status === "sent")).toBe(true);
  });

  it("keeps the submission when an email fails, and records why", async () => {
    const p = await ready();
    t.mailer.send.mockRejectedValueOnce(new EmailError("The email service could not be reached."));
    const res = await p.submit();
    expect(res.status).toBe(200);
    expect(res.body.notifications).toMatchObject({ failed: 1, errorRef: expect.any(String) });
    expect((await p.read()).version.status).toBe("pending_approval");
    const failed = (await deliveries(p.versionId)).filter((row) => row.status === "failed");
    expect(failed).toMatchObject([
      { error: "The email service could not be reached.", errorRef: res.body.notifications.errorRef },
    ]);
    const log = await t.db
      .select()
      .from(activityLogs)
      .where(and(eq(activityLogs.proposalId, p.id), eq(activityLogs.outcome, "failure")));
    expect(log).toMatchObject([{ action: "proposal.approval_request_email", errorRef: failed[0]!.errorRef }]);
  });

  it("sends nothing to an owner who was deactivated", async () => {
    const p = await ready();
    await p.submit();
    const before = about(p.id).length;
    const { id } = (await p.read()).approvals[0];
    await t.db.update(users).set({ status: "deactivated" }).where(eq(users.id, owner.user.id));
    const res = await t.post(`${p.path}/decision`, { approvalId: id, decision: "approved" }, approver.cookie);
    expect([res.status, res.body.notifications.sent, about(p.id).length]).toEqual([200, 0, before]);
  });
});

describe("resending approval emails", () => {
  const fail = () => t.mailer.send.mockRejectedValueOnce(new EmailError("The email service refused the message (400)."));
  const about = (id: string) => t.sent.filter((message) => message.html.includes(id));
  const resend = (p: { path: string }, cookie = owner.cookie) => t.post(`${p.path}/notifications/resend`, {}, cookie);

  it("emails only the approver whose email failed, and only once", async () => {
    await t.signedIn("approver");
    const p = await ready();
    fail();
    const { failed, sent } = (await p.submit()).body.notifications;
    expect(failed).toBe(1);
    expect(sent).toBeGreaterThan(0);
    const reached = about(p.id).map((message) => message.to.address);
    const [missed, ...others] = (await p.read()).failedEmails;
    expect(others).toEqual([]);
    expect(missed).toMatchObject({ error: expect.stringContaining("(400)"), errorRef: expect.any(String) });
    expect((await p.read(approver.cookie)).failedEmails).toEqual([]);

    const clicks = await Promise.all([resend(p), resend(p)]);
    expect(clicks.map((res) => res.status).sort()).toEqual([200, 409]);
    expect(clicks.find((res) => res.status === 200)!.body.notifications).toMatchObject({ sent: 1, failed: 0 });
    const again = about(p.id).slice(reached.length);
    expect(again).toHaveLength(1);
    expect(again[0]!.to.name).toBe(missed.name);
    expect(reached).not.toContain(again[0]!.to.address);
    expect(again[0]).toMatchObject({ senderName: owner.user.name, subject: "Approval needed: proposal for Acme" });
    expect((await p.read()).failedEmails).toEqual([]);
  });

  it("is only for the person who submitted, and only while it waits", async () => {
    const p = await ready();
    fail();
    await p.submit();
    expect((await resend(p, approver.cookie)).status).toBe(409);
    expect((await resend(p, (await t.signedIn("salesperson")).cookie)).status).toBe(404);
    await p.decide({ decision: "approved" });
    expect((await resend(p)).status).toBe(409);
    expect((await p.read()).failedEmails).toEqual([]);
  });

  it("leaves out an approver who was deactivated", async () => {
    const leaver = await t.createUser("approver");
    const p = await ready();
    t.mailer.send.mockImplementation(async (message) => {
      if (message.to.address === leaver.email) throw new EmailError("Refused");
      t.sent.push(message);
      return { providerRef: "ref-1" };
    });
    await p.submit();
    expect((await p.read()).failedEmails).toMatchObject([{ name: leaver.name }]);
    await t.db.update(users).set({ status: "deactivated" }).where(eq(users.id, leaver.id));
    expect((await p.read()).failedEmails).toEqual([]);
    expect((await resend(p)).status).toBe(409);
  });

  it("lets the approver resend a decision, and offers it again if that fails too", async () => {
    const p = await ready();
    await p.submit();
    const before = about(p.id).length;
    fail();
    await p.decide({ decision: "changes_requested", comment: "Shorter" });
    expect((await resend(p)).status).toBe(409);
    fail();
    expect((await resend(p, approver.cookie)).body.notifications).toMatchObject({ sent: 0, failed: 1 });
    expect((await p.read(approver.cookie)).failedEmails).toMatchObject([{ name: owner.user.name }]);
    expect((await resend(p, approver.cookie)).body.notifications).toMatchObject({ sent: 1, failed: 0 });
    const [message] = about(p.id).slice(before);
    expect(message).toMatchObject({
      to: { address: owner.user.email },
      senderName: approver.user.name,
      subject: "Changes requested: proposal for Acme",
    });
  });

  it("offers an interrupted email again, but not one that is still being sent", async () => {
    const p = await ready();
    await p.submit();
    const age = (ms: number) =>
      t.db
        .update(emailDeliveries)
        .set({ status: "pending", createdAt: new Date(Date.now() - ms) })
        .where(eq(emailDeliveries.recipient, approver.user.email));
    await age(1_000);
    expect(await p.read()).toMatchObject({ failedEmails: [], emailsSending: true });
    expect((await resend(p)).status).toBe(409);
    await age(61_000);
    expect(await p.read()).toMatchObject({ failedEmails: [{ name: approver.user.name }], emailsSending: false });
    expect((await resend(p)).body.notifications).toMatchObject({ sent: 1 });
  });
});

describe("GET /api/approvals", () => {
  it("lists what this approver can decide, longest wait first", async () => {
    const author = await t.signedIn("approver");
    const queue = async (cookie: string) =>
      (await t.get("/api/approvals", cookie)).body.approvals.map((row: { proposalId: string }) => row.proposalId);
    const [late, early, own, draft, decided] = [await ready(), await ready(), await ready(author), await ready(), await ready()];
    for (const p of [late, early, own, decided]) await p.submit();
    await decided.decide({ decision: "approved" });
    await t.db
      .update(approvals)
      .set({ submittedAt: new Date("2020-01-01") })
      .where(eq(approvals.versionId, early.versionId));

    const seen = await queue(author.cookie);
    expect(seen[0]).toBe(early.id);
    expect(seen).toContain(late.id);
    for (const p of [own, draft, decided]) expect(seen).not.toContain(p.id);
    expect(await queue(approver.cookie)).toContain(own.id);
    expect((await t.get("/api/approvals", owner.cookie)).status).toBe(403);
    expect((await t.get("/api/approvals")).status).toBe(401);
  });
});
