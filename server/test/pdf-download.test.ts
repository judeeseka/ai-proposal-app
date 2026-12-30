import { eq } from "drizzle-orm";
import { extractText, getDocumentProxy } from "unpdf";
import { beforeAll, expect, it, vi } from "vitest";
import { activityLogs, proposalVersions, sectionKind, sections } from "../src/db/schema.js";
import * as template from "../src/services/pdf-template.js";
import { setup } from "./helpers.js";

vi.mock("../src/services/pdf-template.js", { spy: true });

let t: Awaited<ReturnType<typeof setup>>;
let owner: Awaited<ReturnType<typeof t.signedIn>>;
beforeAll(async () => {
  t = await setup();
  owner = await t.signedIn("salesperson");
});

async function proposal(status: (typeof proposalVersions.$inferSelect)["status"]) {
  const intake = {
    clientName: "Ngọzi Ọbi",
    clientEmail: "ngozi@acme.example",
    companyName: "Acme",
    dateOfCall: "2026-12-01",
    salespersonName: "Sam",
    proposedTimeline: "6 weeks",
    estimatedPricing: "₦5,000,000",
  };
  const { id } = (await t.post("/api/proposals", intake, owner.cookie)).body as { id: string };
  const [version] = await t.db
    .update(proposalVersions)
    .set({ status })
    .where(eq(proposalVersions.proposalId, id))
    .returning();
  await t.db.insert(sections).values(
    sectionKind.enumValues.map((kind) => ({
      versionId: version!.id,
      kind,
      content: kind === "deliverables" ? "- A report\n- A dashboard" : `${kind} text`,
      warnings: [{ code: "price", message: "Internal warning" }],
    })),
  );
  return { id, path: `/api/proposals/${id}` };
}

it("follows the template and keeps characters outside Latin-1", async () => {
  const p = await proposal("approved");
  const res = await t.get(`${p.path}/pdf`, owner.cookie);
  expect([res.status, res.type]).toEqual([200, "application/pdf"]);
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(res.body as Buffer)), { mergePages: true });
  const inOrder = [
    "Proposal for Ngọzi Ọbi", "Prepared by Sam", "1 December 2026", "1. Introduction", "introduction text",
    "2. Proposed solution", "Project scope", "Recommended approach", "3. Deliverables", "A dashboard",
    "4. Timeline", "6 weeks", "5. Pricing", "₦5,000,000", "6. Next steps", "Warm regards,", "Koya Talent", "1 / 1",
  ];
  let from = 0;
  for (const part of inOrder) {
    const at = text.indexOf(part, from);
    expect(at, `${part} in ${text}`).toBeGreaterThanOrEqual(from);
    from = at + part.length;
  }
  expect(text).not.toContain("Internal warning");
});

it("is refused before approval and to a colleague", async () => {
  for (const status of ["draft", "pending_approval", "changes_requested"] as const) {
    expect((await t.get(`${(await proposal(status)).path}/pdf`, owner.cookie)).status).toBe(409);
  }
  const other = await t.signedIn("salesperson");
  expect((await t.get(`${(await proposal("approved")).path}/pdf`, other.cookie)).status).toBe(404);
});

it("records a failure and keeps the approval", async () => {
  const p = await proposal("approved");
  vi.mocked(template.renderPdf).mockRejectedValueOnce(new Error("no memory"));
  const res = await t.get(`${p.path}/pdf`, owner.cookie);
  expect([res.status, res.body.error]).toEqual([500, "The PDF couldn't be created. Please try again."]);
  const entries = await t.db.select().from(activityLogs).where(eq(activityLogs.proposalId, p.id));
  expect(entries.find((entry) => entry.action === "proposal.pdf")).toMatchObject({
    outcome: "failure",
    errorRef: res.body.referenceId,
  });
  expect((await t.get(p.path, owner.cookie)).body.proposal.version.status).toBe("approved");
  expect((await t.get(`${p.path}/pdf`, owner.cookie)).status).toBe(200);
});
