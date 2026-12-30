import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, db } from "../src/db/index.js";
import * as s from "../src/db/schema.js";
import { logActivity } from "../src/services/activity-service.js";

let userId: string;
let proposalId: string;
let versionId: string;

/** Drizzle wraps driver errors, so look for the constraint name in the cause. */
const violates = (constraint: string) =>
  expect.objectContaining({ cause: expect.objectContaining({ message: expect.stringContaining(constraint) }) });

afterAll(() => closeDb());

beforeAll(async () => {
  const [user] = await db
    .insert(s.users)
    .values({ name: "Ada", email: "ada@example.com", role: "salesperson" })
    .returning();
  userId = user!.id;
  const [proposal] = await db.insert(s.proposals).values({ ownerId: userId, createdBy: userId }).returning();
  proposalId = proposal!.id;
  const [version] = await db
    .insert(s.proposalVersions)
    .values({ proposalId, versionNumber: 1, createdBy: userId })
    .returning();
  versionId = version!.id;
});

describe("constraints", () => {
  it("treats emails as unique regardless of case", async () => {
    await expect(
      db.insert(s.users).values({ name: "Ada", email: "ADA@example.com", role: "approver" }),
    ).rejects.toEqual(violates("users_email_unique"));
  });

  it("requires a password on active accounts", async () => {
    await expect(
      db.insert(s.users).values({ name: "B", email: "b@example.com", role: "approver", status: "active" }),
    ).rejects.toEqual(violates("users_active_has_password"));
  });

  it("allows one version of each number", async () => {
    await expect(
      db.insert(s.proposalVersions).values({ proposalId, versionNumber: 1, createdBy: userId }),
    ).rejects.toEqual(violates("proposal_versions_number_unique"));
  });

  it("requires a comment when changes are requested", async () => {
    await expect(
      db.insert(s.approvals).values({
        versionId,
        submittedBy: userId,
        decidedBy: userId,
        decidedAt: new Date(),
        decision: "changes_requested",
        comment: "  ",
      }),
    ).rejects.toEqual(violates("approvals_changes_need_comment"));
  });

  it("allows one open submission per version", async () => {
    await db.insert(s.approvals).values({ versionId, submittedBy: userId });
    await expect(db.insert(s.approvals).values({ versionId, submittedBy: userId })).rejects.toEqual(
      violates("approvals_one_open_per_version"),
    );
  });

  it("allows one client decision per version", async () => {
    const link = (tokenHash: string) => ({
      versionId,
      tokenHash,
      expiresAt: new Date(),
      decision: "accepted" as const,
      decidedAt: new Date(),
    });
    await db.insert(s.clientLinks).values(link("a"));
    await expect(db.insert(s.clientLinks).values(link("b"))).rejects.toEqual(
      violates("client_links_one_decision_per_version"),
    );
  });

  it("requires an email's link to match its kind", async () => {
    await expect(
      db.insert(s.emailDeliveries).values({ kind: "invite", recipient: "x@example.com", idempotencyKey: crypto.randomUUID() }),
    ).rejects.toEqual(violates("email_deliveries_link_matches_kind"));
  });

  it("limits supporting files to 5 MB", async () => {
    await expect(
      db.insert(s.supportingFiles).values({
        proposalId,
        source: "upload",
        sizeBytes: 5 * 1024 * 1024 + 1,
        extractedText: "x",
      }),
    ).rejects.toEqual(violates("supporting_files_size"));
  });
});

describe("activity log", () => {
  it("rolls back the change when the log write fails", async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.update(s.users).set({ name: "Changed" });
        await logActivity(tx, { actor: { type: "user", id: crypto.randomUUID() }, action: "test" });
      }),
    ).rejects.toThrow();
    const [user] = await db.select().from(s.users);
    expect(user!.name).toBe("Ada");
  });

  it("refuses updates and deletes", async () => {
    await logActivity(db, { actor: { type: "system" }, action: "test" });
    await expect(db.update(s.activityLogs).set({ action: "edited" })).rejects.toEqual(violates("insert only"));
    await expect(db.delete(s.activityLogs)).rejects.toEqual(violates("insert only"));
    await expect(db.execute(sql`truncate activity_logs`)).rejects.toEqual(violates("insert only"));
  });
});
