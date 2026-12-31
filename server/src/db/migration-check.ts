import { readFile } from "node:fs/promises";
import { sql } from "drizzle-orm";
import type { Db } from "./index.js";

type Journal = { entries: { tag: string; when: number }[] };

// The same distance from src/db and dist/db.
const journalUrl = new URL("../../drizzle/meta/_journal.json", import.meta.url);

/** Names the migrations this version of the code has that the database doesn't. Drizzle stores each one's "when". */
export async function findMissingMigrations(db: Db) {
  const { entries } = JSON.parse(await readFile(journalUrl, "utf8")) as Journal;
  const table = await db.execute(sql`select to_regclass('drizzle.__drizzle_migrations') is not null as found`);
  const [{ found } = { found: false }] = (table as unknown as { rows: { found: boolean }[] }).rows;
  if (!found) return entries.map(({ tag }) => tag);
  const applied = await db.execute(sql`select created_at::text as applied_at from drizzle.__drizzle_migrations`);
  const times = new Set((applied as unknown as { rows: { applied_at: string }[] }).rows.map((row) => Number(row.applied_at)));
  return entries.filter(({ when }) => !times.has(when)).map(({ tag }) => tag);
}
