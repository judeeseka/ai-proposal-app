import { and, asc, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { EmailError } from "../src/config/mailer.js";
import { activityLogs, clientLinks, emailDeliveries, proposalVersions, sections, users } from "../src/db/schema.js";
import { setup } from "./helpers.js";

type Person = Awaited<ReturnType<typeof t.signedIn>>;

let t: Awaited<ReturnType<typeof setup>>;
let owner: Person;
beforeAll(async () => {
  t = await setup();
  owner = await t.signedIn("salesperson");
});

const view = (token: string) => t.post("/api/client-review/view", { token });
const answer = (token: string, decision: string, comment?: string) =>
  t.post("/api/client-review/decision", { token, decision, comment });

/** An approved proposal that was emailed. The token comes from the message, as the client's would. */
async function sentProposal(by: Person = owner) {
  const intake = {
    clientName: "Ngozi",
    clientEmail: "ngozi@acme.example",
    companyName: "Acme",
    salespersonName: "Sam",
    proposedTimeline: "6 weeks",
    estimatedPricing: "$5,000",
    clientNeedsSummary: "Private note about Acme",
  };
  const { id } = (await t.post("/api/proposals", intake, by.cookie)).body as { id: string };
  const [version] = await t.db
    .update(proposalVersions)
    .set({ status: "approved" })
    .where(eq(proposalVersions.proposalId, id))
    .returning();
  await t.db.insert(sections).values({
    versionId: version!.id,
    kind: "introduction",
    content: "Hello Acme",
    warnings: [{ code: "price", message: "Internal warning" }],
  });
  const path = `/api/proposals/${id}`;
  const send = async () => {
    const before = t.sent.length;
    await t.post(`${path}/send`, {}, by.cookie);
    return /\/p#([\w-]+)/.exec(t.sent[before]!.html)![1]!;
  };
  const token = await send();
  return {
    id,
    path,
    token,
    send,
    versionId: version!.id,
    read: async () => (await t.get(path, by.cookie)).body.proposal,
    log: () =>
      t.db.select().from(activityLogs).where(eq(activityLogs.proposalId, id)).orderBy(asc(activityLogs.createdAt)),
  };
}

describe("the link", () => {
  it("shows the document without signing in, and records nothing", async () => {
    const p = await sentProposal();
    const before = (await p.log()).length;
    const res = await view(p.token);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ document: { title: "Proposal for Ngozi", preparedBy: "Sam" }, response: null });
    expect(res.body.document.parts).toHaveLength(6);
    for (const secret of ["Internal warning", "Private note", p.id, p.versionId, owner.user.email]) {
      expect(res.text).not.toContain(secret);
    }
    const pdf = await t.post("/api/client-review/pdf", { token: p.token });
    expect([pdf.status, pdf.type]).toEqual([200, "application/pdf"]);
    expect((await p.read()).version.status).toBe("sent");
    expect(await p.log()).toHaveLength(before);
  });

  it("is refused everywhere once it is unknown, expired, replaced or ended", async () => {
    const expired = await sentProposal();
    await t.db.update(clientLinks).set({ expiresAt: new Date(0) }).where(eq(clientLinks.versionId, expired.versionId));
    const replaced = await sentProposal();
    const latest = await replaced.send();
    const ended = await sentProposal();
    await t.post(`${ended.path}/link/revoke`, {}, owner.cookie);
    const revised = await sentProposal();
    await t.post(`${revised.path}/versions`, {}, owner.cookie);

    for (const [token, message] of [
      ["unknown", "isn't valid"],
      [expired.token, "has expired"],
      [replaced.token, "no longer works"],
      [ended.token, "no longer works"],
      [revised.token, "no longer works"],
    ] as const) {
      for (const res of [
        await view(token),
        await t.post("/api/client-review/pdf", { token }),
        await answer(token, "accepted"),
      ]) {
        expect([res.status, res.body.error]).toEqual([404, expect.stringContaining(message)]);
        expect(res.text).not.toContain("Acme");
      }
    }
    expect((await view(latest)).status).toBe(200);
  });
});

describe("the answer", () => {
  it("is saved with its comment, and the owner is told", async () => {
    const p = await sentProposal();
    const res = await answer(p.token, "declined", " Too expensive ");
    expect([res.status, res.body.response]).toEqual([
      200,
      { decision: "declined", comment: "Too expensive", decidedAt: expect.any(String) },
    ]);
    expect(await p.read()).toMatchObject({
      version: { status: "declined" },
      canSend: false,
      delivery: { response: { decision: "declined", comment: "Too expensive" } },
    });
    const message = t.sent.at(-1)!;
    expect(message).toMatchObject({ to: { address: owner.user.email }, subject: "Declined: proposal for Acme" });
    expect(message.senderName).toBe("Ngozi via Koya Talent");
    expect(message.html).toContain("Ngozi has declined your proposal for Acme.");
    expect(message.html).toContain(`/dashboard/proposals/${p.id}`);
    expect(message.html).not.toContain("Too expensive");
    const entry = (await p.log()).find((item) => item.action === "proposal.declined");
    expect(entry).toMatchObject({ actorType: "client", actorId: null, versionId: p.versionId });
    // Still readable until the link expires.
    expect((await view(p.token)).body.response.decision).toBe("declined");
  });

  it("is accepted once, even when two arrive together", async () => {
    const p = await sentProposal();
    const results = await Promise.all([answer(p.token, "accepted"), answer(p.token, "declined")]);
    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
    const { status } = (await p.read()).version;
    const before = t.sent.length;
    expect((await answer(p.token, status)).status).toBe(200);
    expect(t.sent).toHaveLength(before);
    expect((await answer(p.token, "maybe")).status).toBe(400);
  });

  it("proves delivery when the email service never confirmed it", async () => {
    const p = await sentProposal();
    await t.db.update(proposalVersions).set({ status: "approved" }).where(eq(proposalVersions.id, p.versionId));
    expect((await answer(p.token, "accepted")).status).toBe(200);
    expect((await p.read()).version.status).toBe("accepted");
    expect((await p.log()).filter((item) => item.action === "proposal.sent").map((item) => item.actorType)).toEqual([
      "user",
      "system",
    ]);
  });

  it("stands when the owner's email fails, and the client isn't told", async () => {
    const p = await sentProposal();
    t.mailer.send.mockRejectedValueOnce(new EmailError("Refused"));
    const res = await answer(p.token, "accepted");
    expect(res.status).toBe(200);
    expect(res.text).not.toContain("Refused");
    const [delivery] = await t.db
      .select({ status: emailDeliveries.status })
      .from(emailDeliveries)
      .innerJoin(clientLinks, eq(clientLinks.id, emailDeliveries.clientLinkId))
      .where(and(eq(clientLinks.versionId, p.versionId), eq(emailDeliveries.kind, "client_response")));
    expect(delivery).toEqual({ status: "failed" });
  });

  it("emails nobody when the owner was deactivated", async () => {
    const leaver = await t.signedIn("salesperson");
    const p = await sentProposal(leaver);
    await t.db.update(users).set({ status: "deactivated" }).where(eq(users.id, leaver.user.id));
    const before = t.sent.length;
    expect((await answer(p.token, "accepted")).status).toBe(200);
    expect(t.sent).toHaveLength(before);
  });
});
