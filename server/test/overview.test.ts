import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { approvals, clientLinks, emailDeliveries, proposals, proposalVersions } from "../src/db/schema.js";
import { recentWeeks } from "../src/services/overview-service.js";
import { setup } from "./helpers.js";

type Person = Awaited<ReturnType<typeof t.signedIn>>;
type Status = (typeof proposalVersions.$inferInsert)["status"];

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const ago = (ms: number) => new Date(Date.now() - ms);

let t: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => {
  t = await setup();
});

const load = async ({ cookie }: Person) => {
  const res = await t.get("/api/overview", cookie);
  expect(res.status).toBe(200);
  return res.body;
};

/** One proposal whose versions have these statuses, oldest first. Returns the newest version. */
async function addProposal({ user }: Person, statuses: Status[], createdAt = new Date()) {
  const [proposal] = await t.db
    .insert(proposals)
    .values({ ownerId: user.id, createdBy: user.id, createdAt })
    .returning();
  const versions = await t.db
    .insert(proposalVersions)
    .values(
      statuses.map((status, index) => ({
        proposalId: proposal!.id,
        versionNumber: index + 1,
        createdBy: user.id,
        companyName: "Acme",
        status,
      })),
    )
    .returning();
  return { id: proposal!.id, versionId: versions.at(-1)!.id };
}

type Link = Partial<typeof clientLinks.$inferInsert>;
async function addSend(versionId: string, status: "pending" | "sent" | "failed", link: Link = {}, createdAt = new Date()) {
  const [row] = await t.db
    .insert(clientLinks)
    .values({ versionId, tokenHash: crypto.randomUUID(), expiresAt: new Date(Date.now() + DAY), createdAt, ...link })
    .returning();
  await t.db.insert(emailDeliveries).values({
    kind: "proposal",
    clientLinkId: row!.id,
    recipient: "client@example.com",
    idempotencyKey: crypto.randomUUID(),
    status,
    createdAt,
  });
}

describe("GET /api/overview", () => {
  it("needs a session and takes no input", async () => {
    expect((await t.get("/api/overview")).status).toBe(401);
    const { cookie } = await t.signedIn("salesperson");
    expect((await t.get("/api/overview?user=1", cookie)).status).toBe(400);
  });

  it("has an answer before there is any data", async () => {
    const { counts, actions, performance } = await load(await t.signedIn("salesperson"));
    expect(counts).toEqual({ total: 0, pendingApproval: 0, sent: 0, accepted: 0 });
    expect(actions).toEqual({ items: [], hasMore: false });
    expect(performance).toMatchObject({ accepted: 0, answered: 0, submitSeconds: null, approvalSeconds: null });
    expect(performance.weeks).toHaveLength(12);
  });

  it("counts the latest versions: a salesperson's own, or the whole team's for an approver", async () => {
    const [owner, colleague, approver] = [
      await t.signedIn("salesperson"),
      await t.signedIn("salesperson"),
      await t.signedIn("approver"),
    ];
    const before = (await load(approver)).counts;
    await addProposal(owner, ["pending_approval"]);
    await addProposal(owner, ["sent", "accepted"]);
    await addProposal(owner, ["sent", "draft"]);
    await addProposal(colleague, ["sent"]);

    expect((await load(owner)).counts).toEqual({ total: 3, pendingApproval: 1, sent: 0, accepted: 1 });
    expect((await load(colleague)).counts).toEqual({ total: 1, pendingApproval: 0, sent: 1, accepted: 0 });
    expect((await load(approver)).counts).toEqual({
      total: before.total + 4,
      pendingApproval: before.pendingApproval + 1,
      sent: before.sent + 1,
      accepted: before.accepted + 1,
    });
  });
});

describe("needs your action", () => {
  const reasons = async (person: Person) =>
    Object.fromEntries((await load(person)).actions.items.map((item: { id: string; reason: string }) => [item.id, item.reason]));

  it("lists what waits for the owner, and nobody else's", async () => {
    const owner = await t.signedIn("salesperson");
    const approver = await t.signedIn("approver");
    const returned = await addProposal(owner, ["changes_requested"]);
    const failed = await addProposal(owner, ["approved"]);
    await addSend(failed.versionId, "failed");
    const interrupted = await addProposal(owner, ["approved"]);
    await addSend(interrupted.versionId, "pending", {}, ago(5 * MINUTE));
    const unsent = await addProposal(owner, ["approved"]);
    const expired = await addProposal(owner, ["sent"]);
    await addSend(expired.versionId, "sent", { expiresAt: ago(MINUTE) });

    expect(await reasons(owner)).toEqual({
      [returned.id]: "returned",
      [failed.id]: "send_failed",
      [interrupted.id]: "send_failed",
      [unsent.id]: "not_sent",
      [expired.id]: "link_expired",
    });
    expect(await reasons(approver)).toEqual({});

    // Each one goes once it is dealt with.
    await t.db.update(proposalVersions).set({ status: "pending_approval" }).where(eq(proposalVersions.id, returned.versionId));
    await addSend(expired.versionId, "sent", {}, new Date(Date.now() + 1000));
    for (const { versionId } of [failed, interrupted, unsent]) {
      await t.db.update(proposalVersions).set({ status: "sent" }).where(eq(proposalVersions.id, versionId));
    }
    expect(await reasons(owner)).toEqual({});
  });

  it("leaves out what needs nothing from the owner", async () => {
    const owner = await t.signedIn("salesperson");
    for (const status of ["draft", "pending_approval", "accepted", "declined"] as const) await addProposal(owner, [status]);
    await addProposal(owner, ["approved", "draft"]);
    const sending = await addProposal(owner, ["approved"]);
    await addSend(sending.versionId, "pending");
    const live = await addProposal(owner, ["sent"]);
    await addSend(live.versionId, "sent");
    const ended = await addProposal(owner, ["sent"]);
    await addSend(ended.versionId, "sent", { expiresAt: ago(MINUTE), revokedAt: ago(DAY) });
    const resending = await addProposal(owner, ["sent"]);
    await addSend(resending.versionId, "sent", { expiresAt: ago(MINUTE) }, ago(8 * DAY));
    await addSend(resending.versionId, "pending");

    expect(await reasons(owner)).toEqual({});
  });

  it("shows the longest wait first, and says when there are more", async () => {
    const owner = await t.signedIn("salesperson");
    const ids: string[] = [];
    for (let days = 11; days > 0; days -= 1) {
      const { id } = await addProposal(owner, ["changes_requested"]);
      await t.db.update(proposals).set({ updatedAt: ago(days * DAY) }).where(eq(proposals.id, id));
      ids.push(id);
    }
    const { items, hasMore } = (await load(owner)).actions;
    expect(items.map((item: { id: string }) => item.id)).toEqual(ids.slice(0, 10));
    expect(hasMore).toBe(true);
  });
});

describe("performance", () => {
  it("starts each week on Monday in UTC", () => {
    const days = (now: string) => recentWeeks(new Date(now)).map((week) => week.toISOString().slice(0, 10));
    expect(days("2027-01-03T23:59:59Z").at(-1)).toBe("2026-12-28");
    expect(days("2027-01-04T00:00:00Z").at(-1)).toBe("2027-01-04");
    expect(days("2027-01-04T00:00:00Z")[0]).toBe("2026-10-19");
  });

  it("measures the last 12 weeks, for the right people", async () => {
    const [owner, colleague, approver] = [
      await t.signedIn("salesperson"),
      await t.signedIn("salesperson"),
      await t.signedIn("approver"),
    ];
    const before = (await load(approver)).performance;
    const weeks = recentWeeks();
    const at = (week: number, ms = 0) => new Date(weeks[week]!.getTime() + ms);
    const decided = (versionId: string, submittedAt: Date, minutes: number) => ({
      versionId,
      submittedBy: owner.user.id,
      submittedAt,
      decidedBy: approver.user.id,
      decidedAt: new Date(submittedAt.getTime() + minutes * MINUTE),
    });

    // Created on the first moment of a week, returned once, then accepted in the next week.
    const first = await addProposal(owner, ["accepted"], at(3));
    await t.db.insert(approvals).values([
      { ...decided(first.versionId, at(3, 10 * MINUTE), 20), decision: "changes_requested", comment: "More detail." },
      { ...decided(first.versionId, at(3, 90 * MINUTE), 40), decision: "approved" },
    ]);
    await addSend(first.versionId, "sent", { decision: "accepted", decidedAt: at(4) });
    // Created on the last moment of a week.
    const second = await addProposal(owner, ["declined"], at(4, -1));
    await t.db.insert(approvals).values({ ...decided(second.versionId, at(4, 30 * MINUTE - 1), 60), decision: "approved" });
    await addSend(second.versionId, "sent", { decision: "declined", decidedAt: at(5) });
    // Too old to count.
    const old = await addProposal(owner, ["accepted"], at(0, -2 * DAY));
    await t.db.insert(approvals).values({ ...decided(old.versionId, at(0, -DAY), 5), decision: "approved" });
    await addSend(old.versionId, "sent", { decision: "accepted", decidedAt: at(0, -1) });

    const own = (await load(owner)).performance;
    expect(own).toMatchObject({ accepted: 1, answered: 2 });
    // Only the first submission counts: 10 and 30 minutes.
    expect(own.submitSeconds).toBeCloseTo(20 * 60, 0);
    // 20, 40 and 60 minutes.
    expect(own.approvalSeconds).toBeCloseTo(40 * 60, 0);
    expect(own.weeks.map(({ created }: { created: number }) => created)).toEqual([0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(own.weeks.map(({ accepted }: { accepted: number }) => accepted)).toEqual([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]);
    expect(own.weeks[3].week).toBe(weeks[3]!.toISOString().slice(0, 10));

    expect((await load(colleague)).performance).toMatchObject({ answered: 0, submitSeconds: null });
    expect((await load(approver)).performance.answered).toBe(before.answered + 2);
  });
});
