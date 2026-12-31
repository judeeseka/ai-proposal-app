import * as Sentry from "@sentry/node";
import { DrizzleQueryError } from "drizzle-orm";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { monitoringOptions } from "../src/config/monitoring.js";
import * as proposalService from "../src/services/proposal-service.js";
import { reportError } from "../src/utils/report-error.js";
import { setup } from "./helpers.js";

vi.mock("../src/services/proposal-service.js", { spy: true });

const outgoing: string[] = [];
let t: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => {
  t = await setup();
  Sentry.init({
    ...monitoringOptions("https://key@sentry.invalid/1"),
    transport: () => ({
      send: async (envelope) => {
        outgoing.push(JSON.stringify(envelope));
        return {};
      },
      flush: async () => true,
    }),
  });
});
afterEach(() => {
  outgoing.length = 0;
});
const sent = async () => {
  await Sentry.flush();
  return outgoing.join("\n");
};

it("reports a failed request under the reference the user sees, without the request", async () => {
  const { cookie } = await t.signedIn("salesperson");
  vi.mocked(proposalService.createProposal).mockRejectedValueOnce(new Error("disk full"));
  const res = await t.post("/api/proposals", { clientNeedsSummary: "Confidential need" }, cookie);
  expect(res.status).toBe(500);
  const text = await sent();
  expect(text).toContain("disk full");
  expect(text).toContain(res.body.referenceId);
  for (const secret of ["Confidential need", cookie, cookie.split("=")[1]!, process.env.API_KEY!]) {
    expect(text).not.toContain(secret);
  }
});

it("doesn't report expected refusals", async () => {
  expect((await t.get("/api/proposals")).status).toBe(401);
  expect((await t.post("/api/auth/login", { email: "x" })).status).toBe(400);
  expect(await sent()).toBe("");
});

it("removes link tokens, email addresses, query parameters and unlisted context", async () => {
  const token = "Zk3v-9_".repeat(6);
  reportError("Test", new Error(`Refused ngozi@acme.example at https://app.example/p#${token}`), {
    referenceId: "ref-1",
    userId: "user-7",
  });
  reportError("Test", new DrizzleQueryError("insert into users", ["hash-in-params"], new Error("connection lost")));
  const text = await sent();
  expect(text).toContain("ref-1");
  expect(text).toContain("connection lost");
  for (const secret of [token, "ngozi@acme.example", "user-7", "hash-in-params"]) expect(text).not.toContain(secret);
});
