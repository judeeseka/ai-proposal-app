import { asc, eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { EmailError } from "../src/config/mailer.js";
import { activityLogs, emailDeliveries, proposalVersions, sectionKind, sections } from "../src/db/schema.js";
import { deliveriesSettled } from "../src/services/delivery-service.js";
import { setup } from "./helpers.js";

let t: Awaited<ReturnType<typeof setup>>;
let owner: Awaited<ReturnType<typeof t.signedIn>>;
beforeAll(async () => {
  t = await setup();
  owner = await t.signedIn("salesperson");
  await t.createUser("approver");
});
beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(() => vi.useRealTimers());

async function proposal(status: "draft" | "approved") {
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
  const { id } = (await t.post("/api/proposals", intake, owner.cookie)).body as { id: string };
  const [version] = await t.db
    .update(proposalVersions)
    .set({ status })
    .where(eq(proposalVersions.proposalId, id))
    .returning();
  await t.db
    .insert(sections)
    .values(sectionKind.enumValues.map((kind) => ({ versionId: version!.id, kind, content: `${kind} for Acme` })));
  const path = `/api/proposals/${id}`;
  return {
    id,
    post: (action: string) => t.post(`${path}/${action}`, {}, owner.cookie),
    read: async () => (await t.get(path, owner.cookie)).body.proposal,
  };
}

/** Runs the request while the email service takes longer than anyone waits. */
async function whileSlow<T>(request: () => PromiseLike<T>) {
  let accept = () => {};
  let refuse = () => {};
  t.mailer.send.mockImplementationOnce(
    () =>
      new Promise((resolve, reject) => {
        accept = () => resolve({ providerRef: "slow" });
        refuse = () => reject(new EmailError("The email service refused the message (400)."));
      }),
  );
  const calls = t.mailer.send.mock.calls.length;
  const response = Promise.resolve(request());
  await expect.poll(() => t.mailer.send.mock.calls.length).toBe(calls + 1);
  vi.advanceTimersByTime(5_000);
  return { res: await response, accept, refuse, sends: () => t.mailer.send.mock.calls.length - calls };
}

const newest = async () =>
  (await t.db.select().from(emailDeliveries).orderBy(asc(emailDeliveries.createdAt))).at(-1)!;

it("doesn't call a slow approval email failed, and records it once it is accepted", async () => {
  const p = await proposal("draft");
  const { res, accept } = await whileSlow(() => p.post("submit"));
  expect(res.body).toEqual({ notifications: { sent: 0, pending: 1, failed: 0, errorRef: null } });
  expect((await newest()).status).toBe("pending");
  accept();
  await deliveriesSettled();
  expect(await newest()).toMatchObject({ status: "sent", providerRef: "slow", error: null });
});

it("blocks a second send while a slow one is under way, then marks the proposal as sent", async () => {
  const p = await proposal("approved");
  const { res, accept, sends } = await whileSlow(() => p.post("send"));
  expect(res.body).toEqual({ delivery: { status: "pending" } });
  expect(await p.read()).toMatchObject({ version: { status: "approved" }, delivery: { lastSend: { status: "pending" } } });
  expect((await p.post("send")).status).toBe(409);
  accept();
  await deliveriesSettled();
  expect(sends()).toBe(1);
  expect((await p.read()).version.status).toBe("sent");
});

it("records a slow email as failed when it is refused in the end", async () => {
  const p = await proposal("draft");
  const { res, refuse } = await whileSlow(() => p.post("submit"));
  expect(res.body.notifications).toMatchObject({ pending: 1, failed: 0 });
  refuse();
  await deliveriesSettled();
  const { status, errorRef } = await newest();
  expect(status).toBe("failed");
  const log = await t.db.select().from(activityLogs).where(eq(activityLogs.proposalId, p.id));
  expect(log.find((entry) => entry.outcome === "failure")).toMatchObject({ errorRef });
});
