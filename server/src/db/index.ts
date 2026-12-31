import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import pg from "pg";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import * as schema from "./schema.js";

/** Satisfied by node-postgres, by PGlite in tests, and by a transaction on either. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 10_000,
});
// Without a listener, a dropped idle connection would crash the process.
pool.on("error", (error) => logger.error({ reason: error.message }, "Idle database connection failed"));

export const db = drizzle(pool, { schema }) as Db;

export const verifyDbConnection = async () => {
  await db.execute(sql`select 1`);
};

export const closeDb = () => pool.end();
