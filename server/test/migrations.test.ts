import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, it } from "vitest";

/** A new database hides enum problems, because Postgres allows new values of a type made in the same transaction. */
it.each([
  ["approval", 5],
  ["client response", 6],
])("adds the %s emails to a database that is already in use", async (_name, before) => {
  const older = await mkdtemp(join(tmpdir(), "proposal-migrations-"));
  const client = new PGlite();
  try {
    await cp("drizzle", older, { recursive: true });
    const journalPath = join(older, "meta/_journal.json");
    const journal = JSON.parse(await readFile(journalPath, "utf8")) as { entries: { idx: number }[] };
    journal.entries = journal.entries.filter(({ idx }) => idx < before);
    await writeFile(journalPath, JSON.stringify(journal));

    await migrate(drizzle(client), { migrationsFolder: older });
    await client.exec(`
      insert into users (id, name, email, role) values ('00000000-0000-4000-8000-000000000001', 'A', 'a@example.com', 'approver');
      insert into user_tokens (id, user_id, purpose, token_hash, expires_at)
        values ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'invite', 'x', now());
      insert into email_deliveries (kind, user_token_id, recipient, idempotency_key)
        values ('invite', '00000000-0000-4000-8000-000000000002', 'a@example.com', gen_random_uuid());
    `);
    await migrate(drizzle(client), { migrationsFolder: "drizzle" });
    const { rows } = await client.query("select kind, approval_id from email_deliveries");
    expect(rows).toEqual([{ kind: "invite", approval_id: null }]);
  } finally {
    await client.close();
    await rm(older, { recursive: true, force: true });
  }
});
