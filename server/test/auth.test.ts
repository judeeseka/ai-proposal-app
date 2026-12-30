import { eq } from "drizzle-orm";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { activityLogs, sessions, userTokens } from "../src/db/schema.js";
import { issueLink } from "../src/services/link-service.js";
import { API_KEY, APP_URL, PASSWORD, setup, tokenFrom } from "./helpers.js";

let t: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => {
  t = await setup();
});

const newPassword = "another long password";
const link = async (userId: string, purpose: "invite" | "password_reset") =>
  tokenFrom((await issueLink(t.db, { userId, purpose, createdBy: null })).url);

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
      expect(res.body.error).toBe(answers[0].body.error);
    }
    const logs = await t.db.select().from(activityLogs).where(eq(activityLogs.targetUserId, active.id));
    expect(logs).toMatchObject([{ action: "auth.login", outcome: "failure" }]);
  });

  it("refuses an expired session", async () => {
    const { user, cookie } = await t.signedIn("salesperson");
    await t.db.update(sessions).set({ expiresAt: new Date(Date.now() - 1) }).where(eq(sessions.userId, user.id));
    expect((await t.get("/api/auth/me", cookie)).status).toBe(401);
  });

  describe("limits", () => {
    const attempt = (email: string, ip?: string, password = "wrong") => {
      const req = t.post("/api/auth/login", { email, password });
      return ip ? req.set("X-Client-IP", ip) : req;
    };

    it("stops repeated failures for one email across addresses", async () => {
      for (let n = 0; n < 10; n += 1) expect((await attempt("target@example.com", `10.0.0.${n}`)).status).toBe(401);
      expect((await attempt("target@example.com", "10.0.0.11")).status).toBe(429);
    });

    it("stops one address without affecting anyone else", async () => {
      const ip = "10.1.0.1";
      const failures = await Promise.all(Array.from({ length: 50 }, (_, n) => attempt(`many${n}@example.com`, ip)));
      expect(failures.every((res) => res.status === 401)).toBe(true);
      const user = await t.createUser("salesperson");
      expect((await attempt(user.email, ip, PASSWORD)).status).toBe(429);
      expect((await attempt(user.email, "10.1.0.2", PASSWORD)).status).toBe(200);
    });

    it("doesn't count successful sign-ins", async () => {
      const user = await t.createUser("salesperson");
      for (let n = 0; n < 55; n += 1) expect((await attempt(user.email, "10.2.0.1", PASSWORD)).status).toBe(200);
    });

    it("never shares a limit between visitors whose address is unknown", async () => {
      await Promise.all(Array.from({ length: 55 }, (_, n) => attempt(`unknown${n}@example.com`)));
      const user = await t.createUser("salesperson");
      expect((await attempt(user.email, undefined, PASSWORD)).status).toBe(200);
      expect((await attempt(user.email, "not-an-address", PASSWORD)).status).toBe(200);
      expect(JSON.stringify(t.warnLog.mock.calls)).toContain("Visitor address missing");
    });
  });
});

describe("request checks", () => {
  it("refuses changes from another origin or none", async () => {
    const login = () =>
      request(t.app).post("/api/auth/login").set("X-API-Key", API_KEY).send({ email: "a@example.com", password: "x" });
    expect((await login().set("Origin", "https://evil.example")).status).toBe(403);
    expect((await login()).status).toBe(403);
  });

  it("returns a reference ID that matches the server log", async () => {
    const res = await t.get("/api/nothing-here");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: expect.any(String), referenceId: expect.any(String) });
    expect(JSON.stringify(t.warnLog.mock.calls)).toContain(res.body.referenceId);
  });

  it("refuses callers without the API key, except on the health check", async () => {
    const body = { email: "a@example.com", password: "x" };
    const login = () => request(t.app).post("/api/auth/login").set("Origin", APP_URL).set("X-Client-IP", "10.3.0.1");
    expect((await login().send(body)).status).toBe(403);
    expect((await login().set("X-API-Key", "wrong").send(body)).status).toBe(403);
    expect((await login().set("X-API-Key", API_KEY.replace(/.$/, "!")).send(body)).status).toBe(403);
    expect((await request(t.app).get("/api/health")).body).toEqual({ status: "ok" });
  });

  it("refuses unknown fields", async () => {
    const res = await t.post("/api/auth/login", { email: "a@example.com", password: "x", role: "approver" });
    expect(res.status).toBe(400);
  });

  it("answers malformed JSON with 400", async () => {
    const res = await request(t.app)
      .post("/api/auth/login")
      .set("X-API-Key", API_KEY)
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
