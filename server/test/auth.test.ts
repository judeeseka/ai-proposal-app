import { eq } from "drizzle-orm";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { activityLogs, sessions, userTokens } from "../src/db/schema.js";
import { issueLink } from "../src/modules/auth/links.js";
import { APP_URL, PASSWORD, setup, tokenFrom } from "./helpers.js";

let t: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => {
  t = await setup();
});

const newPassword = "another long password";
const link = async (userId: string, purpose: "invite" | "password_reset") =>
  tokenFrom((await issueLink(t.db, { userId, purpose, createdBy: null, appUrl: APP_URL })).url);

describe("signing in", () => {
  it("starts and ends a session", async () => {
    const user = await t.createUser("salesperson");
    const res = await t.post("/api/auth/login", { email: user.email.toUpperCase(), password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: user.id, name: user.name, email: user.email, role: "salesperson" });
    const header = res.get("Set-Cookie")![0]!;
    expect(header).toMatch(/HttpOnly/);
    expect(header).toMatch(/SameSite=Lax/);

    const cookie = header.split(";")[0]!;
    expect((await t.get("/api/auth/me", cookie)).body.user.id).toBe(user.id);
    expect((await t.post("/api/auth/logout", {}, cookie)).status).toBe(204);
    expect((await t.get("/api/auth/me", cookie)).status).toBe(401);
  });

  it("gives the same answer for every failed sign-in", async () => {
    const active = await t.createUser("salesperson");
    const invited = await t.createUser("salesperson", "invited");
    const deactivated = await t.createUser("salesperson", "deactivated");
    const answers = await Promise.all([
      t.post("/api/auth/login", { email: active.email, password: "wrong" }),
      t.post("/api/auth/login", { email: "nobody@example.com", password: PASSWORD }),
      t.post("/api/auth/login", { email: invited.email, password: PASSWORD }),
      t.post("/api/auth/login", { email: deactivated.email, password: PASSWORD }),
    ]);
    for (const res of answers) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("bad_credentials");
      expect(res.body.error.message).toBe(answers[0].body.error.message);
    }
    const logs = await t.db.select().from(activityLogs).where(eq(activityLogs.targetUserId, active.id));
    expect(logs).toMatchObject([{ action: "auth.login", outcome: "failure" }]);
  });

  it("refuses an expired session", async () => {
    const { user, cookie } = await t.signedIn("salesperson");
    await t.db.update(sessions).set({ expiresAt: new Date(Date.now() - 1) }).where(eq(sessions.userId, user.id));
    expect((await t.get("/api/auth/me", cookie)).status).toBe(401);
  });

  it("limits repeated failures for one email across addresses", async () => {
    const app = t.newApp();
    const attempt = (n: number) =>
      request(app)
        .post("/api/auth/login")
        .set("Origin", APP_URL)
        .set("X-Forwarded-For", `10.0.0.${n}`)
        .send({ email: "target@example.com", password: "wrong" });
    for (let n = 0; n < 10; n += 1) expect((await attempt(n)).status).toBe(401);
    expect((await attempt(11)).status).toBe(429);
  });
});

describe("request checks", () => {
  it("refuses changes from another origin or none", async () => {
    const login = () => request(t.app).post("/api/auth/login").send({ email: "a@example.com", password: "x" });
    expect((await login().set("Origin", "https://evil.example")).status).toBe(403);
    expect((await login()).status).toBe(403);
  });

  it("returns a reference ID that matches the server log", async () => {
    const res = await t.get("/api/nothing-here");
    expect(res.status).toBe(404);
    expect(t.errorLog.mock.calls.flat().join()).toContain(res.body.error.referenceId);
  });

  it("answers malformed JSON with 400", async () => {
    const res = await request(t.app)
      .post("/api/auth/login")
      .set("Origin", APP_URL)
      .set("Content-Type", "application/json")
      .send("{oops");
    expect(res.status).toBe(400);
  });
});

describe("password links", () => {
  it("activates an invited user once", async () => {
    const user = await t.createUser("salesperson", "invited");
    const token = await link(user.id, "invite");
    const check = await t.post("/api/auth/token/check", { token });
    expect(check.body).toEqual({ name: user.name, email: user.email, purpose: "invite" });

    expect((await t.post("/api/auth/set-password", { token, password: "short" })).status).toBe(400);
    expect((await t.post("/api/auth/set-password", { token, password: newPassword })).status).toBe(204);
    await t.signIn(user.email, newPassword);
    expect((await t.post("/api/auth/set-password", { token, password: newPassword })).status).toBe(400);
  });

  it("ends existing sessions after a reset", async () => {
    const { user, cookie } = await t.signedIn("salesperson");
    const token = await link(user.id, "password_reset");
    expect((await t.post("/api/auth/set-password", { token, password: newPassword })).status).toBe(204);
    expect((await t.get("/api/auth/me", cookie)).status).toBe(401);
    expect((await t.post("/api/auth/login", { email: user.email, password: PASSWORD })).status).toBe(401);
  });

  it("refuses expired and replaced links", async () => {
    const user = await t.createUser("salesperson", "invited");
    const replaced = await link(user.id, "invite");
    const expired = await link(user.id, "invite");
    await t.db.update(userTokens).set({ expiresAt: new Date(Date.now() - 1) }).where(eq(userTokens.userId, user.id));
    for (const token of [replaced, expired, "made-up"]) {
      expect((await t.post("/api/auth/token/check", { token })).status).toBe(400);
      expect((await t.post("/api/auth/set-password", { token, password: newPassword })).status).toBe(400);
    }
  });
});
