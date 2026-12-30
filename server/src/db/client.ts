import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import pg from "pg";
import * as schema from "./schema.js";

/** Satisfied by node-postgres, by PGlite in tests, and by a transaction on either. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export function connect(databaseUrl: string) {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    max: 10,
    connectionTimeoutMillis: 10_000,
  });
  // Without a listener, a dropped idle connection would crash the process.
  pool.on("error", (error) =>
    console.error("Idle database connection failed:", error.message),
  );
  return { db: drizzle(pool, { schema }) as Db, close: () => pool.end() };
}
