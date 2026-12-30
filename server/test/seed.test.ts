import { beforeAll, expect, it } from "vitest";
import { seedApprover } from "../src/db/seedApprover.js";
import { APP_URL, setup, tokenFrom } from "./helpers.js";

let t: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => {
  t = await setup();
});

it("creates the first approver once and can reset them", async () => {
  const input = { name: "First", email: "First@example.com", appUrl: APP_URL, reset: false };
  const url = await seedApprover(t.db, input);
  const password = "the first password";
  await t.post("/api/auth/set-password", { token: tokenFrom(url!), password });
  const cookie = await t.signIn("first@example.com", password);
  expect((await t.get("/api/users", cookie)).status).toBe(200);

  expect(await seedApprover(t.db, input)).toBeNull();
  await expect(seedApprover(t.db, { ...input, email: "second@example.com" })).rejects.toThrow("already exists");

  const reset = await seedApprover(t.db, { ...input, reset: true });
  const check = await t.post("/api/auth/token/check", { token: tokenFrom(reset!) });
  expect(check.body.purpose).toBe("password_reset");
});
