import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  interface ProvidedContext {
    snapshot: string;
  }
}

/** Creating a database takes seconds, so migrate once and let each test file restore a copy. */
export default async function globalSetup(project: TestProject) {
  const dir = await mkdtemp(join(tmpdir(), "proposal-tests-"));
  const client = new PGlite();
  await migrate(drizzle(client), { migrationsFolder: "drizzle" });
  const snapshot = join(dir, "db.tar");
  await writeFile(snapshot, Buffer.from(await (await client.dumpDataDir("none")).arrayBuffer()));
  await client.close();
  project.provide("snapshot", snapshot);
  return () => rm(dir, { recursive: true, force: true });
}
