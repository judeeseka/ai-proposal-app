import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { proposalVersions, supportingFiles } from "../src/db/schema.js";
import { API_KEY, APP_URL, setup } from "./helpers.js";
import { makePdf } from "./pdf.js";

let t: Awaited<ReturnType<typeof setup>>;
let owner: Awaited<ReturnType<typeof t.signedIn>>;
beforeAll(async () => {
  t = await setup();
  owner = await t.signedIn("salesperson");
});

async function draft() {
  const { id } = (await t.post("/api/proposals", { clientName: "Ngozi", companyName: "Acme" }, owner.cookie)).body;
  const path = `/api/proposals/${id}`;
  return {
    id: id as string,
    path,
    materials: async () => (await t.get(path, owner.cookie)).body.proposal.materials,
    paste: (text: string) => t.post(`${path}/materials`, { text }, owner.cookie),
    upload: (filename: string, data: Buffer, cookie = owner.cookie) =>
      request(t.app)
        .post(`${path}/materials/upload`)
        .query({ filename })
        .set("X-API-Key", API_KEY)
        .set("Origin", APP_URL)
        .set("Cookie", cookie)
        .set("Content-Type", "application/octet-stream")
        .send(data),
  };
}

describe("supporting material", () => {
  it("stores text from pasted, TXT, MD and PDF material", async () => {
    const p = await draft();
    expect((await p.paste("  Call notes\nline two ")).status).toBe(201);
    expect((await p.upload("notes.TXT", Buffer.from("\uFEFFCafé notes"))).status).toBe(201);
    expect((await p.upload("brief.md", Buffer.from("# Brief"))).status).toBe(201);
    expect((await p.upload("old.pdf", makePdf(["Page one", "Page two"]))).status).toBe(201);
    const items = await p.materials();
    expect(items.map((item: { filename: string; preview: string }) => [item.filename, item.preview])).toEqual([
      [null, "Call notes\nline two"],
      ["notes.TXT", "Café notes"],
      ["brief.md", "# Brief"],
      ["old.pdf", "Page one\n\nPage two"],
    ]);
    expect(items[0]).toMatchObject({ characters: 19, relevance: null, kept: null });
    expect(items[0]).not.toHaveProperty("extractedText");
  });

  it.each([
    ["scan.pdf", makePdf([""]), 422, "no text"],
    ["fake.pdf", Buffer.from("hello"), 422, "valid PDF"],
    ["broken.pdf", Buffer.from("%PDF-1.4 nonsense"), 422, "couldn't read"],
    ["long.pdf", makePdf(Array<string>(201).fill("x")), 422, "200 pages"],
    ["binary.txt", Buffer.from([0xff, 0xfe, 0x41, 0x00]), 422, "UTF-8"],
    ["nulls.txt", Buffer.from("a\0b"), 422, "UTF-8"],
    ["blank.txt", Buffer.from("  \n"), 422, "no text"],
    ["empty.txt", Buffer.alloc(0), 400, "empty"],
    ["photo.png", Buffer.from("x"), 422, "TXT, MD or PDF"],
    ["constructor", Buffer.from("x"), 422, "TXT, MD or PDF"],
    ["big.txt", Buffer.alloc(4 * 1024 * 1024 + 1, "a"), 413, "4 MB"],
    ["wordy.txt", Buffer.alloc(100_001, "a"), 422, "100,001 characters"],
  ])("refuses %s", async (filename, data, status, message) => {
    const p = await draft();
    const res = await p.upload(filename, data);
    expect([res.status, res.body.error]).toEqual([status, expect.stringContaining(message)]);
    expect(await p.materials()).toEqual([]);
  });

  it("limits the number of items and the total text", async () => {
    const full = await draft();
    for (let i = 0; i < 3; i += 1) expect((await full.paste("a".repeat(100_000))).status).toBe(201);
    expect((await full.paste("b")).body.error).toContain("300,000 characters in total");

    const many = await draft();
    await t.db
      .insert(supportingFiles)
      .values(
        Array.from({ length: 10 }, () => ({
          proposalId: many.id,
          source: "paste" as const,
          sizeBytes: 1,
          extractedText: "a",
        })),
      );
    expect((await many.paste("b")).body.error).toContain("up to 10 items");
  });

  it("keeps, removes and deletes items, for the owner only", async () => {
    const p = await draft();
    await p.paste("notes");
    const [item] = await p.materials();
    const path = `${p.path}/materials/${item.id}`;
    const [colleague, approver] = await Promise.all([t.signedIn("salesperson"), t.signedIn("approver")]);
    for (const [cookie, status] of [["", 401], [colleague.cookie, 404], [approver.cookie, 403]] as const) {
      expect((await t.send("patch", path, cookie, { kept: false })).status).toBe(status);
      expect((await t.send("delete", path, cookie)).status).toBe(status);
      expect((await t.post(`${p.path}/materials`, { text: "x" }, cookie)).status).toBe(status);
      expect((await p.upload("a.txt", Buffer.from("x"), cookie)).status).toBe(status);
    }
    expect((await t.send("patch", path, owner.cookie, { kept: false })).status).toBe(204);
    expect((await p.materials())[0].kept).toBe(false);
    expect((await t.send("patch", path, owner.cookie, { kept: true })).status).toBe(204);

    const elsewhere = await draft();
    expect((await t.send("delete", `${elsewhere.path}/materials/${item.id}`, owner.cookie)).status).toBe(404);
    expect((await t.send("delete", path, owner.cookie)).status).toBe(204);
    expect(await p.materials()).toEqual([]);
  });

  it("gives the full text to the owner and approvers, and to nobody else", async () => {
    const p = await draft();
    const text = `Start ${"long ".repeat(100)}end`;
    await p.paste(text);
    const [item] = await p.materials();
    expect(item.preview).toHaveLength(160);
    const path = `${p.path}/materials/${item.id}`;
    const [colleague, approver] = await Promise.all([t.signedIn("salesperson"), t.signedIn("approver")]);
    for (const { cookie } of [owner, approver]) {
      const res = await t.get(path, cookie);
      expect([res.status, res.body]).toEqual([200, { text }]);
    }
    expect((await t.get(path, colleague.cookie)).status).toBe(404);
    expect((await t.get(path)).status).toBe(401);
    expect((await t.get(`${(await draft()).path}/materials/${item.id}`, owner.cookie)).status).toBe(404);
  });

  it("clears relevance and decisions when the client changes, but not for other edits", async () => {
    const p = await draft();
    await t.db.insert(supportingFiles).values({
      proposalId: p.id,
      source: "paste",
      sizeBytes: 1,
      extractedText: "a",
      relevance: "unrelated",
      relevanceReason: "Other client",
      kept: true,
    });
    const edit = (body: object) => t.send("patch", `${p.path}/intake`, owner.cookie, body);
    await edit({ projectScope: "New scope", companyName: "Acme" });
    expect((await p.materials())[0]).toMatchObject({ relevance: "unrelated", kept: true });
    await edit({ companyName: "Globex" });
    expect((await p.materials())[0]).toMatchObject({ relevance: null, relevanceReason: null, kept: null });
  });

  it("refuses changes once the proposal is no longer a draft", async () => {
    const p = await draft();
    await t.db.update(proposalVersions).set({ status: "sent" });
    expect((await p.paste("x")).status).toBe(409);
  });
});
