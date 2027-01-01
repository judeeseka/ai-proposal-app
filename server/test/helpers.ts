import request from "supertest";
import { afterAll, vi } from "vitest";
import { app } from "../src/app.js";
import { type Mailer, mailer as appMailer, type Message } from "../src/config/mailer.js";
import { closeDb, db } from "../src/db/index.js";
import * as schema from "../src/db/schema.js";
import type { SessionUser } from "../src/services/auth-service.js";
import { logger } from "../src/utils/logger.js";
import { hashPassword } from "../src/utils/passwords.js";

export const APP_URL = "http://localhost:3000";
export const API_KEY = process.env.API_KEY!;
export const PASSWORD = "correct horse battery";

/** Everything Claude and a submission need. */
export const completeIntake = {
  clientName: "Ngozi",
  clientEmail: "ngozi@acme.example",
  companyName: "Acme",
  dateOfCall: "2026-12-01",
  clientNeedsSummary: "Slow invoicing.",
  projectScope: "Invoices",
  goalsAndObjectives: "Fewer errors",
  recommendedServices: "A workflow",
  proposedTimeline: "6 weeks",
  estimatedPricing: "$5,000",
};

export async function setup() {
  afterAll(() => closeDb());
  const warnLog = vi.spyOn(logger, "warn");
  const sent: Message[] = [];
  const mailer = { send: vi.mocked(appMailer.send) };
  mailer.send.mockImplementation((async (message) => {
    sent.push(message);
    return { providerRef: "ref-1" };
  }) satisfies Mailer["send"]);
  const passwordHash = await hashPassword(PASSWORD);
  let count = 0;

  async function createUser(
    role: SessionUser["role"],
    status: "invited" | "active" | "deactivated" = "active",
  ) {
    count += 1;
    const [user] = await db
      .insert(schema.users)
      .values({
        name: `User ${count}`,
        email: `user${count}@example.com`,
        role,
        status,
        passwordHash: status === "invited" ? null : passwordHash,
      })
      .returning();
    return user!;
  }

  const post = (path: string, body: object = {}, cookie = "", key: string = crypto.randomUUID()) =>
    request(app)
      .post(path)
      .set("X-API-Key", API_KEY)
      .set("Origin", APP_URL)
      .set("Cookie", cookie)
      .set("Idempotency-Key", key)
      .send(body);
  const send = (method: "patch" | "delete", path: string, cookie = "", body: object = {}) =>
    (method === "patch" ? request(app).patch(path) : request(app).delete(path))
      .set("X-API-Key", API_KEY)
      .set("Origin", APP_URL)
      .set("Cookie", cookie)
      .send(body);
  const get = (path: string, cookie = "") => request(app).get(path).set("X-API-Key", API_KEY).set("Cookie", cookie);

  async function signIn(email: string, password = PASSWORD) {
    const res = await post("/api/auth/login", { email, password });
    if (res.status !== 200) throw new Error(`Sign-in failed: ${res.status} ${res.text}`);
    return res.get("Set-Cookie")![0]!.split(";")[0]!;
  }

  async function signedIn(role: SessionUser["role"]) {
    const user = await createUser(role);
    return { user, cookie: await signIn(user.email) };
  }

  return { db, app, mailer, sent, warnLog, createUser, post, send, get, signIn, signedIn };
}

export const tokenFrom = (text: string) => /(?:accept-invite|reset-password)#([\w-]+)/.exec(text)![1]!;
