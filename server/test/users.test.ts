import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { activityLogs, users } from "../src/db/schema.js";
import { EmailError } from "../src/config/mailer.js";
import { deactivateUser } from "../src/services/user-service.js";
import { setup, tokenFrom } from "./helpers.js";

let t: Awaited<ReturnType<typeof setup>>;
let approver: Awaited<ReturnType<typeof t.signedIn>>;
beforeAll(async () => {
  t = await setup();
  approver = await t.signedIn("approver");
});

type ListedUser = { id: string; status: string; invite: { status: string; error: string; errorRef: string } | null };
const listed = async (id: string) => {
  const res = await t.get("/api/users", approver.cookie);
  expect(JSON.stringify(res.body)).not.toMatch(/hash/i);
  return (res.body.users as ListedUser[]).find((u) => u.id === id)!;
};

describe("access", () => {
  const routes = [
    ["get", "/api/users"],
    ["post", "/api/users"],
    ["post", "/api/users/ID/resend-invite"],
    ["post", "/api/users/ID/reset-link"],
    ["post", "/api/users/ID/deactivate"],
    ["post", "/api/users/ID/reactivate"],
  ] as const;

  it("refuses salespeople and signed-out visitors on every user route", async () => {
    const { user, cookie } = await t.signedIn("salesperson");
    for (const [method, path] of routes) {
      const url = path.replace("ID", user.id);
      const send = (c: string) => (method === "get" ? t.get(url, c) : t.post(url, {}, c));
      expect((await send(cookie)).status, `${method} ${path}`).toBe(403);
      expect((await send("")).status, `${method} ${path}`).toBe(401);
    }
  });
});

describe("invites", () => {
  it("emails a link that works", async () => {
    const email = "new.person@example.com";
    const res = await t.post("/api/users", { name: "<b>New</b>", email, role: "salesperson" }, approver.cookie);
    expect(res.status).toBe(201);
    expect(res.body.delivery).toEqual({ status: "sent" });
    const message = t.sent.at(-1)!;
    expect(message.to.address).toBe(email);
    expect(message.senderName).toBe(approver.user.name);
    expect(message.subject).toBe(`${approver.user.name} added you to Koya Talent Proposals`);
    expect(message.replyTo).toBe(approver.user.email);
    expect(message.html).toContain(`${approver.user.name}<br>Koya Talent`);
    expect(message.html).toContain("&lt;b&gt;New&lt;/b&gt;");

    const password = "a long new password";
    await t.post("/api/auth/set-password", { token: tokenFrom(message.html), password });
    await t.signIn(email, password);
    expect(await listed(res.body.userId)).toMatchObject({ status: "active", invite: null });
  });

  it("refuses a duplicate email in any case", async () => {
    const body = { name: "Copy", email: approver.user.email.toUpperCase(), role: "salesperson" };
    const res = await t.post("/api/users", body, approver.cookie);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already has an account/);
  });

  it("records a failed email and lets the approver retry", async () => {
    t.mailer.send.mockRejectedValueOnce(new EmailError("The email service could not be reached."));
    const body = { name: "Retry", email: "retry@example.com", role: "salesperson" };
    const res = await t.post("/api/users", body, approver.cookie);
    expect(res.status).toBe(201);
    expect(res.body.delivery).toMatchObject({ status: "failed", error: "The email service could not be reached." });
    const { userId, delivery } = res.body;
    expect((await listed(userId)).invite).toMatchObject({ status: "failed", errorRef: delivery.errorRef });
    const logs = await t.db.select().from(activityLogs).where(eq(activityLogs.errorRef, delivery.errorRef));
    expect(logs).toMatchObject([{ action: "user.invite_email", outcome: "failure", targetUserId: userId }]);
    const failedToken = tokenFrom(t.mailer.send.mock.lastCall![0].html);

    const retry = await t.post(`/api/users/${userId}/resend-invite`, {}, approver.cookie);
    expect(retry.body.delivery.status).toBe("sent");
    expect((await listed(userId)).invite).toMatchObject({ status: "sent", error: null });
    expect((await t.post("/api/auth/token/check", { token: failedToken })).status).toBe(400);
    expect((await t.post("/api/auth/token/check", { token: tokenFrom(t.sent.at(-1)!.html) })).status).toBe(200);
  });

  it("only resends to invited users", async () => {
    const res = await t.post(`/api/users/${approver.user.id}/resend-invite`, {}, approver.cookie);
    expect(res.status).toBe(409);
  });
});

describe("idempotency", () => {
  const body = (name: string) => ({ name, email: `${name}@example.com`, role: "salesperson" });
  const invite = (input: object, key?: string) => t.post("/api/users", input, approver.cookie, key);

  it("answers a repeated invite without sending it again", async () => {
    const key = crypto.randomUUID();
    t.mailer.send.mockClear();
    const first = await invite(body("repeat"), key);
    const second = await invite(body("repeat"), key);
    expect([first.status, second.status]).toEqual([201, 201]);
    expect(second.body).toEqual(first.body);
    expect(t.mailer.send).toHaveBeenCalledTimes(1);
    expect(t.mailer.send.mock.lastCall![0].idempotencyKey).toBe(key);
  });

  it("sends once when the same request arrives several times together", async () => {
    const key = crypto.randomUUID();
    t.mailer.send.mockClear();
    const answers = await Promise.all([1, 2, 3].map(() => invite(body("together"), key)));
    expect(answers.map((res) => res.status)).toEqual([201, 201, 201]);
    expect(new Set(answers.map((res) => res.body.userId)).size).toBe(1);
    expect(t.mailer.send).toHaveBeenCalledTimes(1);
  });

  it("sends a resend once per key", async () => {
    const { userId } = (await invite(body("resend"))).body;
    const resend = (key: string) => t.post(`/api/users/${userId}/resend-invite`, {}, approver.cookie, key);
    const key = crypto.randomUUID();
    t.mailer.send.mockClear();
    expect((await resend(key)).body).toEqual((await resend(key)).body);
    expect(t.mailer.send).toHaveBeenCalledTimes(1);
    await resend(crypto.randomUUID());
    expect(t.mailer.send).toHaveBeenCalledTimes(2);
  });

  it("refuses a key used for something else, and a missing one", async () => {
    const key = crypto.randomUUID();
    await invite(body("original"), key);
    expect((await invite(body("different"), key)).status).toBe(422);
    const other = await t.signedIn("approver");
    expect((await t.post("/api/users", body("original"), other.cookie, key)).status).toBe(422);
    // Later scenarios need the main approver to be the only active one.
    await t.post(`/api/users/${other.user.id}/deactivate`, {}, approver.cookie);
    expect((await invite(body("nokey"), "")).status).toBe(400);
  });
});

describe("reset links", () => {
  it("creates one for active users only", async () => {
    const active = await t.createUser("salesperson");
    const res = await t.post(`/api/users/${active.id}/reset-link`, {}, approver.cookie);
    expect(res.status).toBe(201);
    const check = await t.post("/api/auth/token/check", { token: tokenFrom(res.body.url) });
    expect(check.body.purpose).toBe("password_reset");

    const invited = await t.createUser("salesperson", "invited");
    expect((await t.post(`/api/users/${invited.id}/reset-link`, {}, approver.cookie)).status).toBe(409);
  });
});

describe("deactivation", () => {
  it("ends sessions and links immediately, and can be reversed", async () => {
    const { user, cookie } = await t.signedIn("salesperson");
    const reset = await t.post(`/api/users/${user.id}/reset-link`, {}, approver.cookie);
    expect((await t.post(`/api/users/${user.id}/deactivate`, {}, approver.cookie)).status).toBe(204);
    expect((await t.get("/api/auth/me", cookie)).status).toBe(401);
    expect((await t.post("/api/auth/token/check", { token: tokenFrom(reset.body.url) })).status).toBe(400);

    expect((await t.post(`/api/users/${user.id}/reactivate`, {}, approver.cookie)).status).toBe(204);
    expect((await t.get("/api/auth/me", cookie)).status).toBe(401);
    await t.signIn(user.email);
  });

  it("returns someone without a password to invited", async () => {
    const user = await t.createUser("salesperson", "invited");
    await t.post(`/api/users/${user.id}/deactivate`, {}, approver.cookie);
    await t.post(`/api/users/${user.id}/reactivate`, {}, approver.cookie);
    expect((await listed(user.id)).status).toBe("invited");
  });

  it("refuses your own account", async () => {
    const res = await t.post(`/api/users/${approver.user.id}/deactivate`, {}, approver.cookie);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/your own account/);
  });

  it("refuses the last active approver, even from an approver deactivated mid-request", async () => {
    const stale = await t.createUser("approver", "deactivated");
    await expect(deactivateUser(stale, approver.user.id)).rejects.toMatchObject({ errorCode: "last_approver" });
    const [user] = await t.db.select().from(users).where(eq(users.id, approver.user.id));
    expect(user!.status).toBe("active");
  });
});
