import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { activityLogs, proposalVersions } from "../src/db/schema.js";
import { setup } from "./helpers.js";

type Person = Awaited<ReturnType<typeof t.signedIn>>;
type Entry = { id: string; action: string; proposalId: string | null; [key: string]: unknown };

let t: Awaited<ReturnType<typeof setup>>;
let owner: Person;
let colleague: Person;
let approver: Person;
let proposalId: string;

beforeAll(async () => {
  t = await setup();
  owner = await t.signedIn("salesperson");
  colleague = await t.signedIn("salesperson");
  approver = await t.signedIn("approver");
  proposalId = (await t.post("/api/proposals", { companyName: "Acme" }, owner.cookie)).body.id;
  await t.post("/api/proposals", { companyName: "Other" }, colleague.cookie);
});

const list = async (person: Person, query = "") => {
  const res = await t.get(`/api/activity${query}`, person.cookie);
  expect(res.status).toBe(200);
  return res.body as { entries: Entry[]; nextCursor: string | null };
};

describe("GET /api/activity", () => {
  it("shows salespeople their own proposals only, and approvers everything", async () => {
    const own = await list(owner);
    expect(own.entries).toHaveLength(1);
    expect(own.entries[0]).toMatchObject({
      actorType: "user",
      actorName: owner.user.name,
      action: "proposal.created",
      outcome: "success",
      proposalId,
      companyName: "Acme",
      versionNumber: 1,
    });

    const all = await list(approver);
    expect(new Set(all.entries.map((entry) => entry.companyName))).toEqual(new Set(["Acme", "Other", null]));
    expect(all.entries.map((entry) => entry.action)).toContain("auth.login");
  });

  it("needs a session, and refuses salespeople the account entries", async () => {
    expect((await t.get("/api/activity")).status).toBe(401);
    expect((await t.get("/api/activity?filter=accounts", owner.cookie)).status).toBe(403);
    const { entries } = await list(approver, "?filter=accounts");
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.every((entry) => entry.proposalId === null)).toBe(true);
  });

  it.each(["?filter=other", "?cursor=1", "?page=2"])("refuses %s", async (query) => {
    expect((await t.get(`/api/activity${query}`, approver.cookie)).status).toBe(400);
  });

  it("filters failures, and returns only the details it names", async () => {
    const errorRef = crypto.randomUUID();
    await t.db.insert(activityLogs).values({
      actorType: "user",
      actorId: owner.user.id,
      action: "proposal.generation",
      outcome: "failure",
      proposalId,
      errorRef,
      details: { section: "deliverables", result: "failed", private: "secret value" },
    });
    const res = await t.get("/api/activity?filter=failures", owner.cookie);
    expect(res.body.entries).toEqual([
      expect.objectContaining({ errorRef, section: "deliverables", result: "failed" }),
    ]);
    expect(res.text).not.toContain("secret value");
    expect(res.text).not.toContain("details");
  });

  it("pages through entries saved at the same moment without losing any", async () => {
    const person = await t.signedIn("salesperson");
    const { id } = (await t.post("/api/proposals", {}, person.cookie)).body;
    const [version] = await t.db.select().from(proposalVersions).where(sql`${proposalVersions.proposalId} = ${id}`);
    await t.db.insert(activityLogs).values(
      Array.from({ length: 44 }, () => ({
        actorType: "system" as const,
        action: "test",
        proposalId: id as string,
        versionId: version!.id,
        createdAt: sql`'2030-01-01 00:00:00.123456+00'::timestamptz`,
      })),
    );
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page: Awaited<ReturnType<typeof list>> = await list(person, cursor ? `?cursor=${cursor}` : "");
      seen.push(...page.entries.map((entry) => entry.id));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toHaveLength(45);
    expect(new Set(seen).size).toBe(45);
  });
});
