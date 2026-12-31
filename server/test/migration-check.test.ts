import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, expect, it } from "vitest";
import { closeDb, type Db, db } from "../src/db/index.js";
import { findMissingMigrations } from "../src/db/migration-check.js";

afterAll(() => closeDb());

it("finds nothing missing once every migration has run, then names one that hasn't", async () => {
  expect(await findMissingMigrations(db)).toEqual([]);
  await db.execute(sql`delete from drizzle.__drizzle_migrations where created_at = (select max(created_at) from drizzle.__drizzle_migrations)`);
  const missing = await findMissingMigrations(db);
  expect(missing).toHaveLength(1);
  expect(missing[0]).toMatch(/^\d{4}_/);
});

it("lists every migration for an empty database", async () => {
  const client = new PGlite();
  try {
    expect(await findMissingMigrations(drizzle(client) as unknown as Db)).toContain("0000_init");
  } finally {
    await client.close();
  }
});
