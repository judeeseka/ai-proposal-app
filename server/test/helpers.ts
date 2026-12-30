import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import request from "supertest";
import { afterAll, inject, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import * as schema from "../src/db/schema.js";
import { hashPassword } from "../src/lib/passwords.js";
import type { SessionUser } from "../src/middleware/auth.js";
import type { Mailer, Message } from "../src/modules/email/mailer.js";

export const APP_URL = "http://localhost:3000";
export const PASSWORD = "correct horse battery";

/** One migrated database per test file. */
export async function createDb(): Promise<Db> {
  const loadDataDir = new Blob([await readFile(inject("snapshot"))]);
  const client = new PGlite({ loadDataDir });
  const db = drizzle(client, { schema });
  afterAll(() => client.close());
  return db as unknown as Db;
}

export async function setup() {
  const db = await createDb();
  // Expected errors are logged on every refusal; keep test output readable.
  const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
  const sent: Message[] = [];
  const mailer = {
    send: vi.fn<Mailer["send"]>(async (message) => {
      sent.push(message);
      return { providerRef: "ref-1" };
    }),
  };
  const newApp = () =>
    createApp({ db, mailer, config: { APP_URL, NODE_ENV: "test", TRUST_PROXY_HOPS: 1 } });
  const app = newApp();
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

  const post = (path: string, body: object = {}, cookie = "") =>
    request(app).post(path).set("Origin", APP_URL).set("Cookie", cookie).send(body);
  const get = (path: string, cookie = "") => request(app).get(path).set("Cookie", cookie);

  async function signIn(email: string, password = PASSWORD) {
    const res = await post("/api/auth/login", { email, password });
    if (res.status !== 200) throw new Error(`Sign-in failed: ${res.status} ${res.text}`);
    return res.get("Set-Cookie")![0]!.split(";")[0]!;
  }

  async function signedIn(role: SessionUser["role"]) {
    const user = await createUser(role);
    return { user, cookie: await signIn(user.email) };
  }

  return { db, app, newApp, mailer, sent, errorLog, createUser, post, get, signIn, signedIn };
}

export const tokenFrom = (text: string) => /set-password#([\w-]+)/.exec(text)![1]!;
