import { vi } from "vitest";

// The app imports these as singletons. Tests get an in-process database, and a mailer and
// Claude client that reach nothing.
vi.mock("../src/db/index.js", async () => {
  const { readFile } = await import("node:fs/promises");
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { inject } = await import("vitest");
  const schema = await import("../src/db/schema.js");
  const client = new PGlite({ loadDataDir: new Blob([await readFile(inject("snapshot"))]) });
  return {
    db: drizzle(client, { schema }),
    verifyDbConnection: async () => void (await client.query("select 1")),
    closeDb: () => client.close(),
  };
});

vi.mock("../src/config/mailer.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/config/mailer.js")>()),
  mailer: { send: vi.fn() },
}));

vi.mock("../src/config/claude.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/config/claude.js")>()),
  claude: { model: "claude-sonnet-5-5", ask: vi.fn() },
  noteClaude: { model: "claude-haiku-5-5", ask: vi.fn() },
}));
