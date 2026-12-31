import { eq, sql } from "drizzle-orm";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { activityLogs, emailDeliveries, proposalVersions, sectionKind, sections } from "../src/db/schema.js";
import * as template from "../src/services/pdf-template.js";
import { logger } from "../src/utils/logger.js";
import { setup } from "./helpers.js";

vi.mock("../src/services/pdf-template.js", { spy: true });

type Status = (typeof proposalVersions.$inferSelect)["status"];
type Person = Awaited<ReturnType<typeof t.signedIn>>;

let t: Awaited<ReturnType<typeof setup>>;
let owner: Person;
let approver: Person;
const errorLog = vi.spyOn(logger, "error");

beforeAll(async () => {
  t = await setup();
  owner = await t.signedIn("salesperson");
  approver = await t.signedIn("approver");
  await t.db.execute(sql`create function refuse_log() returns trigger language plpgsql as $$
    begin raise exception 'activity log is down'; end $$`);
});

const breakLog = () =>
  t.db.execute(sql`create trigger refuse_log before insert on activity_logs for each row execute function refuse_log()`);
const repairLog = () => t.db.execute(sql`drop trigger if exists refuse_log on activity_logs`);
afterEach(async () => {
  await repairLog();
  errorLog.mockClear();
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

async function proposal(status: Status = "draft") {
  const { id } = (await t.post("/api/proposals", intake, owner.cookie)).body as { id: string };
  const [version] = await t.db.select().from(proposalVersions).where(eq(proposalVersions.proposalId, id));
  await t.db
    .insert(sections)
    .values(sectionKind.enumValues.map((kind) => ({ versionId: version!.id, kind, content: `${kind} for Acme` })));
  await t.db.update(proposalVersions).set({ status }).where(eq(proposalVersions.id, version!.id));
  const path = `/api/proposals/${id}`;
  return { id, path, read: async () => (await t.get(path, owner.cookie)).body.proposal };
}

async function submitted() {
  const p = await proposal();
  await t.post(`${p.path}/submit`, {}, owner.cookie);
  return { ...p, approvalId: (await p.read()).approvals[0].id as string };
}

const decide = async (decision: Status, comment?: string) => {
  const { approvalId, ...p } = await submitted();
  return { ...p, act: () => t.post(`${p.path}/decision`, { approvalId, decision, comment }, approver.cookie) };
};

const actions = {
  submitting: async () => {
    const p = await proposal();
    return { ...p, act: () => t.post(`${p.path}/submit`, {}, owner.cookie) };
  },
  approving: () => decide("approved"),
  returning: () => decide("changes_requested", "Shorten it."),
  "creating a version": async () => {
    const p = await proposal("approved");
    return { ...p, act: () => t.post(`${p.path}/versions`, {}, owner.cookie) };
  },
  "answering as the client": async () => {
    const p = await proposal("approved");
    t.sent.length = 0;
    await t.post(`${p.path}/send`, {}, owner.cookie);
    const token = /\/p#([\w-]+)/.exec(t.sent[0]!.html)![1]!;
    return { ...p, act: () => t.post("/api/client-review/decision", { token, decision: "accepted" }) };
  },
};

it.each(Object.entries(actions))("changes nothing when %s can't be logged, then works", async (_name, prepare) => {
  const { read, act } = await prepare();
  const before = await read();
  const emails = t.sent.length;

  await breakLog();
  const failed = await act();
  expect(failed.status).toBe(500);
  expect(errorLog).toHaveBeenCalledWith(
    expect.objectContaining({ referenceId: failed.body.referenceId }),
    "Request failed",
  );
  expect(await read()).toEqual(before);
  expect(t.sent).toHaveLength(emails);

  await repairLog();
  expect((await act()).status).toBeLessThan(300);
  expect(await read()).not.toEqual(before);
});

it("keeps the approval when a send can't be recorded, and lets it be sent again", async () => {
  const p = await proposal("approved");
  // Breaks between the email being accepted and its result being saved.
  t.mailer.send.mockImplementationOnce(async () => {
    await breakLog();
    return { providerRef: "ref-1" };
  });
  const res = await t.post(`${p.path}/send`, {}, owner.cookie);
  expect(res.status).toBe(500);
  expect(res.body.referenceId).toBeTruthy();
  expect((await p.read()).version.status).toBe("approved");

  await repairLog();
  // The unfinished attempt counts as interrupted after a minute.
  await t.db
    .update(emailDeliveries)
    .set({ createdAt: new Date(Date.now() - 61_000) })
    .where(eq(emailDeliveries.status, "pending"));
  expect((await p.read()).delivery.lastSend.status).toBe("failed");
  expect((await t.post(`${p.path}/send`, {}, owner.cookie)).body.delivery).toEqual({ status: "sent" });
  expect((await p.read()).version.status).toBe("sent");
});

it("gives the reference of the PDF failure even when that can't be logged", async () => {
  const p = await proposal("approved");
  vi.mocked(template.renderPdf).mockRejectedValueOnce(new Error("no memory"));
  await breakLog();
  const res = await t.get(`${p.path}/pdf`, owner.cookie);
  expect([res.status, res.body.error]).toEqual([500, "The PDF couldn't be created. Please try again."]);
  for (const message of ["PDF failed", "PDF failure could not be saved"]) {
    expect(errorLog).toHaveBeenCalledWith(expect.objectContaining({ referenceId: res.body.referenceId }), message);
  }
  const entries = await t.db.select().from(activityLogs).where(eq(activityLogs.proposalId, p.id));
  expect(entries.map((entry) => entry.action)).not.toContain("proposal.pdf");
});
