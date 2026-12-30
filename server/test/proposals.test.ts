import { beforeAll, describe, expect, it } from "vitest";
import { proposals, proposalVersions } from "../src/db/schema.js";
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
    expect(hidden.body.error.message).toBe(missing.body.error.message);
    expect((await t.get("/api/proposals/not-an-id", owner.cookie)).status).toBe(400);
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
