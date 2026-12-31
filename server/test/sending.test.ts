import { asc, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { EmailError } from "../src/config/mailer.js";
import { activityLogs, clientLinks, emailDeliveries, proposalVersions } from "../src/db/schema.js";
import { hashToken } from "../src/utils/tokens.js";
import { setup } from "./helpers.js";

type Status = (typeof proposalVersions.$inferSelect)["status"];

let t: Awaited<ReturnType<typeof setup>>;
let owner: Awaited<ReturnType<typeof t.signedIn>>;
beforeAll(async () => {
  t = await setup();
  owner = await t.signedIn("salesperson");
});
beforeEach(() => {
  t.sent.length = 0;
});

const intake = {
  clientName: "Ngozi <b>",
  clientEmail: "ngozi@acme.example",
  companyName: "Acme & Sons",
  salespersonName: "Sam",
};

async function proposal(status: Status = "approved") {
  const { id } = (await t.post("/api/proposals", intake, owner.cookie)).body as { id: string };
  const [version] = await t.db
    .update(proposalVersions)
    .set({ status })
    .where(eq(proposalVersions.proposalId, id))
    .returning();
  const path = `/api/proposals/${id}`;
  return {
    path,
    version: version!,
    send: (key?: string, cookie = owner.cookie) => t.post(`${path}/send`, {}, cookie, key),
    endLink: (cookie = owner.cookie) => t.post(`${path}/link/revoke`, {}, cookie),
    read: async () => (await t.get(path, owner.cookie)).body.proposal,
    links: () =>
      t.db.select().from(clientLinks).where(eq(clientLinks.versionId, version!.id)).orderBy(asc(clientLinks.createdAt)),
    actions: async () =>
      (
        await t.db.select().from(activityLogs).where(eq(activityLogs.proposalId, id)).orderBy(asc(activityLogs.createdAt))
      ).map(({ action, outcome }) => `${action} ${outcome}`),
  };
}

const refuseOnce = (message = "The email service refused the message (400).") =>
  t.mailer.send.mockRejectedValueOnce(new EmailError(message));
const listed = async (id: string) =>
  (await t.get("/api/proposals", owner.cookie)).body.proposals.find((item: { id: string }) => item.id === id);
const tokenIn = (html: string) => /\/p#([\w-]+)/.exec(html)![1]!;

describe("sending", () => {
  it("emails the client a private link and marks the proposal as sent", async () => {
    const p = await proposal();
    expect(await p.read()).toMatchObject({ canSend: true, delivery: { lastSend: null, link: null, response: null } });
    const res = await p.send();
    expect([res.status, res.body]).toEqual([200, { delivery: { status: "sent" } }]);

    expect(t.sent).toHaveLength(1);
    const [message] = t.sent;
    expect(message).toMatchObject({
      senderName: "Sam from Koya Talent",
      to: { address: "ngozi@acme.example" },
      replyTo: owner.user.email,
      subject: "Proposal for Acme & Sons",
    });
    expect(message!.html).toContain("Hi Ngozi &lt;b&gt;,");
    expect(message!.html).toContain("This is Sam from Koya Talent.");
    expect(message!.html).toContain("Sam<br>Koya Talent");

    const token = tokenIn(message!.html);
    const [link] = await p.links();
    expect(link!.tokenHash).toBe(hashToken(token));
    const days = (link!.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.99);
    expect(days).toBeLessThanOrEqual(7);
    const stored = JSON.stringify([await t.db.select().from(emailDeliveries), await t.db.select().from(activityLogs)]);
    expect(stored + JSON.stringify(res.body)).not.toContain(token);

    expect(await p.read()).toMatchObject({
      version: { status: "sent" },
      canSend: true,
      delivery: { lastSend: { status: "sent" }, link: { state: "live" } },
    });
    expect((await p.actions()).slice(-2).sort()).toEqual(["proposal.email success", "proposal.sent success"]);
  });

  it("is refused before approval and after an answer", async () => {
    for (const status of ["draft", "pending_approval", "changes_requested", "accepted", "declined"] as const) {
      const p = await proposal(status);
      expect([status, (await p.send()).status]).toEqual([status, 409]);
      expect((await p.read()).version.status).toBe(status);
    }
    expect(t.sent).toHaveLength(0);
  });

  it("is for the owner only", async () => {
    const p = await proposal();
    const approver = await t.signedIn("approver");
    const colleague = await t.signedIn("salesperson");
    expect((await p.send(undefined, approver.cookie)).status).toBe(403);
    expect((await p.send(undefined, colleague.cookie)).status).toBe(404);
    expect((await p.endLink(approver.cookie)).status).toBe(403);
    expect(t.sent).toHaveLength(0);
  });
});

describe("duplicates", () => {
  it("sends once for one key, together or repeated", async () => {
    const p = await proposal();
    const key = crypto.randomUUID();
    const together = await Promise.all([p.send(key), p.send(key), p.send(key)]);
    expect(together.map((res) => res.status)).toEqual([200, 200, 200]);
    expect((await p.send(key)).body).toEqual({ delivery: { status: "sent" } });
    expect(t.sent).toHaveLength(1);
    const other = await proposal();
    expect((await other.send(key)).status).toBe(422);
  });

  it("refuses a second send, a new version and ending the link while one is under way", async () => {
    const p = await proposal();
    let finish = () => {};
    t.mailer.send.mockImplementationOnce(
      () => new Promise((resolve) => (finish = () => resolve({ providerRef: "slow" }))),
    );
    const calls = t.mailer.send.mock.calls.length;
    const first = p.send().then((res) => res);
    await expect.poll(() => t.mailer.send.mock.calls.length).toBe(calls + 1);
    expect((await p.send()).status).toBe(409);
    expect((await t.post(`${p.path}/versions`, {}, owner.cookie)).status).toBe(409);
    expect((await p.endLink()).status).toBe(409);
    finish();
    expect((await first).status).toBe(200);
    expect(await p.links()).toHaveLength(1);
  });

  it("lets an interrupted send be tried again", async () => {
    const p = await proposal();
    const [link] = await t.db
      .insert(clientLinks)
      .values({ versionId: p.version.id, tokenHash: p.path, expiresAt: new Date("2099-01-01") })
      .returning();
    await t.db.insert(emailDeliveries).values({
      kind: "proposal",
      clientLinkId: link!.id,
      recipient: "ngozi@acme.example",
      idempotencyKey: crypto.randomUUID(),
      createdAt: new Date(Date.now() - 61_000),
    });
    const { id, delivery } = await p.read();
    expect(delivery.lastSend).toMatchObject({ status: "failed", error: expect.stringContaining("interrupted") });
    expect(await listed(id)).toMatchObject({ sendFailed: true });
    expect((await p.send()).body).toEqual({ delivery: { status: "sent" } });
  });
});

describe("failures", () => {
  it("keeps the approval, records why and allows a retry", async () => {
    const p = await proposal();
    refuseOnce();
    const res = await p.send();
    expect(res.body.delivery).toMatchObject({ status: "failed", error: expect.stringContaining("(400)") });
    const after = await p.read();
    expect(after).toMatchObject({
      version: { status: "approved" },
      delivery: { lastSend: { status: "failed", errorRef: res.body.delivery.errorRef }, link: null },
    });
    expect(await listed(after.id)).toMatchObject({ sendFailed: true });
    expect((await p.actions()).at(-1)).toBe("proposal.email failure");

    expect((await p.send()).body).toEqual({ delivery: { status: "sent" } });
    expect(await listed(after.id)).toMatchObject({ status: "sent", sendFailed: false });
  });

  it("ends the earlier link only when the new email is accepted", async () => {
    const p = await proposal();
    await p.send();
    refuseOnce();
    await p.send();
    expect((await p.links())[0]!.revokedAt).toBeNull();
    expect(await p.read()).toMatchObject({
      version: { status: "sent" },
      delivery: { lastSend: { status: "failed" }, link: { state: "live" } },
    });
    await p.send();
    expect((await p.links()).map((link) => link.revokedAt === null)).toEqual([false, false, true]);
  });
});

it("ends the link on request, then lets the owner send a new one", async () => {
  const p = await proposal();
  expect((await p.endLink()).status).toBe(409);
  await p.send();
  expect((await p.endLink()).status).toBe(204);
  expect(await p.read()).toMatchObject({ version: { status: "sent" }, delivery: { link: { state: "ended" } } });
  await p.send();
  expect((await p.read()).delivery.link.state).toBe("live");
  await t.db.update(clientLinks).set({ expiresAt: new Date(0) }).where(eq(clientLinks.versionId, p.version.id));
  expect((await p.read()).delivery.link.state).toBe("expired");
});
