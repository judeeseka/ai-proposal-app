import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { activityLogs, proposals, proposalVersions } from "../src/db/schema.js";
import type { SessionUser } from "../src/services/auth-service.js";
import { canApprove, canEdit, canView } from "../src/services/proposal-policy.js";
import { setup } from "./helpers.js";

let t: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => {
  t = await setup();
});

describe("GET /api/proposals/:id", () => {
  it("is open to the owner and approvers only", async () => {
    const [owner, colleague, approver] = await Promise.all([
      t.signedIn("salesperson"),
      t.signedIn("salesperson"),
      t.signedIn("approver"),
    ]);
    const ids = { ownerId: owner.user.id, createdBy: owner.user.id };
    const [proposal] = await t.db.insert(proposals).values(ids).returning();
    await t.db.insert(proposalVersions).values([
      { proposalId: proposal!.id, versionNumber: 1, createdBy: owner.user.id },
      { proposalId: proposal!.id, versionNumber: 2, createdBy: owner.user.id },
    ]);
    const path = `/api/proposals/${proposal!.id}`;

    const own = await t.get(path, owner.cookie);
    expect(own.status).toBe(200);
    expect(own.body.proposal.version.versionNumber).toBe(2);
    expect((await t.get(path, approver.cookie)).status).toBe(200);
    expect((await t.get(path)).status).toBe(401);

    const hidden = await t.get(path, colleague.cookie);
    const missing = await t.get(`/api/proposals/${crypto.randomUUID()}`, colleague.cookie);
    expect([hidden.status, missing.status]).toEqual([404, 404]);
    expect(hidden.body.error).toBe(missing.body.error);
    expect((await t.get("/api/proposals/not-an-id", owner.cookie)).status).toBe(400);
  });
});

describe("list, create and intake", () => {
  const complete = {
    clientName: "Ngozi Bello",
    companyName: "Acme Ltd",
    dateOfCall: "2026-12-01",
    clientNeedsSummary: "Slow invoicing.",
  };

  it("saves a partial intake and changes only the fields sent", async () => {
    const { user, cookie } = await t.signedIn("salesperson");
    const created = await t.post("/api/proposals", { companyName: " Acme " }, cookie);
    expect(created.status).toBe(201);
    const path = `/api/proposals/${created.body.id}`;

    expect((await t.send("patch", `${path}/intake`, cookie, { ...complete, projectScope: "A" })).status).toBe(204);
    expect((await t.send("patch", `${path}/intake`, cookie, { projectScope: "" })).status).toBe(204);
    const { proposal } = (await t.get(path, cookie)).body;
    expect(proposal.version).toMatchObject({
      ...complete,
      salespersonName: user.name,
      projectScope: null,
      status: "draft",
      versionNumber: 1,
    });
    expect(proposal).toMatchObject({ canEdit: true, ownerName: user.name, sections: [], materials: [], run: null });

    const log = await t.db.select().from(activityLogs).where(eq(activityLogs.proposalId, created.body.id));
    expect(log.map((entry) => entry.action).sort()).toEqual([
      "proposal.created",
      "proposal.intake_updated",
      "proposal.intake_updated",
    ]);
  });

  it.each([
    [{ clientEmail: "nope" }, "client email"],
    [{ dateOfCall: "2026-02-30" }, "date of call"],
    [{ dateOfCall: "9999-12-31" }, "Date of call can't be in the future."],
    [{ projectScope: "x".repeat(5001) }, "Project scope"],
    [{ clientName: "a\u0000b" }, "Client name"],
    [{ status: "approved" }, ""],
    [{ salespersonName: "Someone Else" }, ""],
  ])("refuses %o", async (body, message) => {
    const { cookie } = await t.signedIn("salesperson");
    const res = await t.post("/api/proposals", body, cookie);
    expect(res.status).toBe(400);
    expect(res.body.error).toContain(message);
  });

  it("never lets an edit put another name on a proposal", async () => {
    const { user, cookie } = await t.signedIn("salesperson");
    const { id } = (await t.post("/api/proposals", complete, cookie)).body;
    const res = await t.send("patch", `/api/proposals/${id}/intake`, cookie, { salespersonName: "Someone Else" });
    expect(res.status).toBe(400);
    expect((await t.get(`/api/proposals/${id}`, cookie)).body.proposal.version.salespersonName).toBe(user.name);
  });

  it("lets only the owner change a proposal, and only as a draft", async () => {
    const [owner, colleague, approver] = await Promise.all([
      t.signedIn("salesperson"),
      t.signedIn("salesperson"),
      t.signedIn("approver"),
    ]);
    const { id } = (await t.post("/api/proposals", complete, owner.cookie)).body;
    const path = `/api/proposals/${id}/intake`;
    const statuses = [];
    for (const cookie of ["", colleague.cookie, approver.cookie]) {
      statuses.push((await t.send("patch", path, cookie, { clientName: "X" })).status);
    }
    expect(statuses).toEqual([401, 404, 403]);
    expect((await t.get(`/api/proposals/${id}`, approver.cookie)).body.proposal.canEdit).toBe(false);

    await t.db.update(proposalVersions).set({ status: "approved" }).where(eq(proposalVersions.proposalId, id));
    expect((await t.send("patch", path, owner.cookie, { clientName: "X" })).status).toBe(409);
  });

  it("pages through own proposals, newest first, and shows approvers everything", async () => {
    const [owner, other, approver] = await Promise.all([
      t.signedIn("salesperson"),
      t.signedIn("salesperson"),
      t.signedIn("approver"),
    ]);
    const updatedAt = new Date("2026-01-01T00:00:00.000Z");
    const rows = await t.db
      .insert(proposals)
      // Equal times check that the ID breaks the tie.
      .values(Array.from({ length: 23 }, () => ({ ownerId: owner.user.id, createdBy: owner.user.id, updatedAt })))
      .returning();
    await t.db
      .insert(proposalVersions)
      .values(rows.map((row) => ({ proposalId: row.id, versionNumber: 1, createdBy: owner.user.id })));

    const first = (await t.get("/api/proposals", owner.cookie)).body;
    const second = (await t.get(`/api/proposals?cursor=${first.nextCursor}`, owner.cookie)).body;
    expect([first.proposals.length, second.proposals.length, second.nextCursor]).toEqual([20, 3, null]);
    const ids = [...first.proposals, ...second.proposals].map((row: { id: string }) => row.id);
    expect(new Set(ids)).toEqual(new Set(rows.map((row) => row.id)));

    // An older version's status doesn't count, and the filter carries across pages.
    await t.db
      .insert(proposalVersions)
      .values(rows.slice(0, 21).map((row) => ({
        proposalId: row.id,
        versionNumber: 2,
        createdBy: owner.user.id,
        status: "approved" as const,
      })));
    const filtered = async (query: string) => (await t.get(`/api/proposals?${query}`, owner.cookie)).body;
    const approved = await filtered("status=approved");
    const rest = await filtered(`status=approved&cursor=${approved.nextCursor}`);
    expect([approved.proposals.length, rest.proposals.length, rest.nextCursor]).toEqual([20, 1, null]);
    expect((await filtered("status=draft")).proposals).toHaveLength(2);
    expect((await t.get("/api/proposals?status=nope", owner.cookie)).status).toBe(400);

    expect((await t.get("/api/proposals", other.cookie)).body.proposals).toEqual([]);
    expect((await t.get("/api/proposals", approver.cookie)).body.proposals).toHaveLength(20);
    expect((await t.get("/api/proposals?cursor=nope", owner.cookie)).status).toBe(400);
    expect((await t.get("/api/proposals")).status).toBe(401);
  });
});

describe("policy", () => {
  const person = (id: string, role: SessionUser["role"]) => ({ id, role, name: id, email: `${id}@example.com` });
  const sam = person("sam", "salesperson");
  const amy = person("amy", "approver");
  const bob = person("bob", "approver");
  const by = (ownerId: string, createdBy = ownerId) => ({ ownerId, createdBy });

  it("lets approvers view but not edit a colleague's proposal", () => {
    expect(canView(amy, by("sam"))).toBe(true);
    expect(canEdit(amy, by("sam"))).toBe(false);
    expect(canEdit(sam, by("sam"))).toBe(true);
    expect(canView(sam, by("amy"))).toBe(false);
  });

  it("never lets anyone approve work they own or wrote", () => {
    expect(canApprove(bob, by("amy"), { createdBy: "amy" })).toBe(true);
    expect(canApprove(sam, by("amy"), { createdBy: "amy" })).toBe(false);
    expect(canApprove(amy, by("amy"), { createdBy: "sam" })).toBe(false);
    expect(canApprove(amy, by("sam", "amy"), { createdBy: "sam" })).toBe(false);
    expect(canApprove(amy, by("sam"), { createdBy: "amy" })).toBe(false);
  });
});
