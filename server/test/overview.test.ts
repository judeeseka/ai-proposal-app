import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { clientLinks, emailDeliveries, proposals, proposalVersions } from "../src/db/schema.js";
import { periodStarts } from "../src/services/overview-service.js";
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

const loadPerformance = async ({ cookie }: Person, period = "year") => {
  const res = await t.get(`/api/overview/performance?period=${period}`, cookie);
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
    const person = await t.signedIn("salesperson");
    const { counts, actions } = await load(person);
    const performance = await loadPerformance(person, "month");
    expect(counts).toEqual({ total: 0, pendingApproval: 0, sent: 0, accepted: 0 });
    expect(actions).toEqual({ items: [], hasMore: false });
    expect(performance.bars).toHaveLength(30);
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

describe("GET /api/overview/performance", () => {
  const days = (period: "week" | "month" | "year", now: string) =>
    periodStarts(period, new Date(now)).map((start) => start.toISOString().slice(0, 10));

  it("divides each period into days or months, in UTC", () => {
    expect(days("week", "2027-01-02T23:59:59Z")).toEqual([
      "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02",
    ]);
    const month = days("month", "2027-01-02T00:00:00Z");
    expect([month.length, month[0], month.at(-1)]).toEqual([30, "2026-12-04", "2027-01-02"]);
    // The 31st must not skip a shorter month.
    const year = days("year", "2027-03-31T12:00:00Z");
    expect([year.length, year[0], year.at(-2), year.at(-1)]).toEqual([12, "2026-04-01", "2027-02-01", "2027-03-01"]);
  });

  it("needs a session and a known period", async () => {
    expect((await t.get("/api/overview/performance")).status).toBe(401);
    const { cookie } = await t.signedIn("salesperson");
    expect((await t.get("/api/overview/performance?period=decade", cookie)).status).toBe(400);
    expect((await t.get("/api/overview/performance", cookie)).body.bars).toHaveLength(30);
  });

  it.each(["week", "month", "year"] as const)("measures the %s, for the right people", async (period) => {
    const [owner, colleague, approver] = [
      await t.signedIn("salesperson"),
      await t.signedIn("salesperson"),
      await t.signedIn("approver"),
    ];
    const before = await loadPerformance(approver, period);
    const starts = periodStarts(period);
    const at = (index: number, ms = 0) => new Date(starts[index]!.getTime() + ms);
    // Created on the first moment of a bar, then accepted in the next one.
    const first = await addProposal(owner, ["accepted"], at(3));
    await addSend(first.versionId, "sent", { decision: "accepted", decidedAt: at(4) });
    // Created on the last moment of a bar.
    const second = await addProposal(owner, ["declined"], at(4, -1));
    await addSend(second.versionId, "sent", { decision: "declined", decidedAt: at(5) });
    // Too old to count.
    const old = await addProposal(owner, ["accepted"], at(0, -2 * DAY));
    await addSend(old.versionId, "sent", { decision: "accepted", decidedAt: at(0, -1) });

    const sum = (bars: { created: number; accepted: number }[]) => [
      bars.reduce((total, { created }) => total + created, 0),
      bars.reduce((total, { accepted }) => total + accepted, 0),
    ];
    const own = await loadPerformance(owner, period);
    expect(own.period).toBe(period);
    expect(own.bars).toEqual(
      starts.map((start, index) => ({
        start: start.toISOString().slice(0, 10),
        created: index === 3 ? 2 : 0,
        accepted: index === 4 ? 1 : 0,
      })),
    );

    expect(sum((await loadPerformance(colleague, period)).bars)).toEqual([0, 0]);
    const [created, accepted] = sum(before.bars);
    expect(sum((await loadPerformance(approver, period)).bars)).toEqual([created! + 2, accepted! + 1]);
  });
});
