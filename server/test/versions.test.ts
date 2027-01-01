import { and, eq } from "drizzle-orm";
import { beforeAll, expect, it } from "vitest";
import { activityLogs, clientLinks, proposalVersions, sections } from "../src/db/schema.js";
import { setup } from "./helpers.js";

let t: Awaited<ReturnType<typeof setup>>;
let owner: Awaited<ReturnType<typeof t.signedIn>>;
beforeAll(async () => {
  t = await setup();
  owner = await t.signedIn("salesperson");
});

type Status = (typeof proposalVersions.$inferSelect)["status"];

async function finished(status: Status) {
  const intake = { clientName: "Ngozi", companyName: "Acme", estimatedPricing: "$5,000" };
  const { id } = (await t.post("/api/proposals", intake, owner.cookie)).body as { id: string };
  const [version] = await t.db
    .update(proposalVersions)
    .set({ status, salespersonName: "An old name" })
    .where(eq(proposalVersions.proposalId, id))
    .returning();
  await t.db
    .insert(sections)
    .values({ versionId: version!.id, kind: "introduction", content: "Hello Acme", edited: true, revision: 5 });
  const path = `/api/proposals/${id}`;
  return {
    id,
    path,
    version: version!,
    read: async (query = "", cookie = owner.cookie) => (await t.get(`${path}${query}`, cookie)).body.proposal,
    revise: (cookie = owner.cookie) => t.post(`${path}/versions`, {}, cookie),
  };
}

it("copies a sent proposal into a new draft, ends its link and keeps the old version", async () => {
  const p = await finished("sent");
  await t.db.insert(clientLinks).values({ versionId: p.version.id, tokenHash: p.id, expiresAt: new Date("2099-01-01") });
  expect(await p.read()).toMatchObject({ canEdit: false, canRevise: true, isLatest: true });

  const created = await p.revise();
  expect([created.status, created.body]).toEqual([201, { versionNumber: 2 }]);
  const latest = await p.read();
  expect(latest).toMatchObject({
    canEdit: true,
    canRevise: false,
    version: { versionNumber: 2, status: "draft", companyName: "Acme", estimatedPricing: "$5,000", salespersonName: owner.user.name },
    versions: [{ versionNumber: 2 }, { versionNumber: 1, status: "sent" }],
    sections: [{ content: "Hello Acme", edited: true, revision: 1 }],
  });
  const [link] = await t.db.select().from(clientLinks).where(eq(clientLinks.versionId, p.version.id));
  expect(link!.revokedAt).not.toBeNull();
  const [entry] = await t.db
    .select()
    .from(activityLogs)
    .where(and(eq(activityLogs.proposalId, p.id), eq(activityLogs.action, "proposal.version_created")));
  expect(entry).toMatchObject({ versionId: latest.version.id, details: { from: 1, linksRevoked: 1 } });

  const edit = { content: "Changed for Acme", revision: 1 };
  expect((await t.send("patch", `${p.path}/sections/introduction`, owner.cookie, edit)).status).toBe(204);
  expect(await p.read("?version=1")).toMatchObject({
    canEdit: false,
    canRevise: false,
    isLatest: false,
    version: { versionNumber: 1, status: "sent" },
    sections: [{ content: "Hello Acme" }],
  });
});

it.each<[Status, number]>([
  ["draft", 409],
  ["pending_approval", 409],
  ["changes_requested", 409],
  ["approved", 201],
  ["declined", 201],
  ["accepted", 409],
])("answers a new version of a %s proposal with %i", async (status, expected) => {
  expect((await (await finished(status)).revise()).status).toBe(expected);
});

it("creates one version from repeated clicks", async () => {
  const p = await finished("approved");
  const clicks = await Promise.all([p.revise(), p.revise()]);
  expect(clicks.map((res) => res.status).sort()).toEqual([201, 409]);
  expect((await p.read()).versions).toHaveLength(2);
});

it("lets only the owner revise, and only viewers see old versions", async () => {
  const [colleague, approver] = await Promise.all([t.signedIn("salesperson"), t.signedIn("approver")]);
  const p = await finished("approved");
  const statuses = [];
  for (const cookie of ["", colleague.cookie, approver.cookie]) statuses.push((await p.revise(cookie)).status);
  expect(statuses).toEqual([401, 404, 403]);
  expect((await p.read("?version=1", approver.cookie)).canRevise).toBe(false);
  expect((await t.get(`${p.path}?version=1`, colleague.cookie)).status).toBe(404);
  expect((await t.get(`${p.path}?version=9`, owner.cookie)).status).toBe(404);
  expect((await t.get(`${p.path}?version=0`, owner.cookie)).status).toBe(400);
});
