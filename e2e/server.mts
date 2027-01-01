/**
 * The real Express app for browser tests, with an in-memory database and stand-ins for Claude and Ensend.
 * Nothing here reaches an outside service. Run through npm run test:e2e.
 */
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import pg from "pg";
import { API_KEY, APP_URL, CONTROL_PORT, DB_PORT, PASSWORD, people, SERVER_PORT } from "./settings.mts";

// Set in full, so values in server/.env are never used.
Object.assign(process.env, {
  NODE_ENV: "test",
  PORT: String(SERVER_PORT),
  DATABASE_URL: `postgres://postgres@127.0.0.1:${DB_PORT}/postgres`,
  DATABASE_URL_DIRECT: "",
  APP_URL,
  API_KEY,
  ANTHROPIC_API_KEY: "unused",
  ANTHROPIC_BASE_URL: "https://api.anthropic.com",
  CLAUDE_MODEL: "claude-sonnet-5-5",
  CLAUDE_NOTE_MODEL: "claude-haiku-5-5",
  ENSEND_SECRET: "unused",
  ENSEND_SENDER_ADDRESS: "proposals@koya.example",
});

/* Database */

const client = new PGlite();
await migrate(drizzle(client), { migrationsFolder: fileURLToPath(new URL("../server/drizzle", import.meta.url)) });
await new PGLiteSocketServer({ db: client, host: "127.0.0.1", port: DB_PORT }).start();
// The socket mixes up results when several connections run queries together, so the app gets one.
const { Pool } = pg;
pg.Pool = class extends Pool {
  constructor(config?: pg.PoolConfig) {
    super({ ...config, max: 1 });
  }
} as typeof Pool;

/* Claude and Ensend */

type Email = { subject: string; recipients: { address: string }[]; message: string };
type Prompt = {
  note?: string;
  intake?: { companyName: string };
  material?: { ref: string }[];
  section?: string;
  instruction?: string | null;
};

const emails: Email[] = [];
const failedOnce = new Set<string>();
/** A name that contains "flaky" fails the first time it is used, then works. */
const failsNow = (kind: string, name: string) => {
  const key = `${kind}:${name}`;
  if (!/flaky/i.test(name) || failedOnce.has(key)) return false;
  failedOnce.add(key);
  return true;
};

/** Copies "Company: Acme" and the like, and says nothing about the rest. */
function readNote(note: string) {
  const find = (label: string) => new RegExp(`^${label}: (.+)$`, "m").exec(note)?.[1] ?? "";
  return {
    kind: "one_client",
    clientName: find("Client"),
    clientEmail: find("Email"),
    companyName: find("Company"),
    dateOfCall: find("Date"),
    clientNeedsSummary: find("Needs"),
    projectScope: find("Scope"),
    goalsAndObjectives: find("Goals"),
    recommendedServices: find("Services"),
    proposedTimeline: find("Timeline"),
    estimatedPricing: find("Pricing"),
  };
}

function writeAnswer(system: string, prompt: Prompt) {
  if (prompt.note !== undefined) return readNote(prompt.note);
  if (system.startsWith("You check supporting material")) {
    return {
      items: (prompt.material ?? []).map(({ ref }) => ({ ref, relevance: "related", reason: "It fits.", otherClients: [] })),
    };
  }
  const company = prompt.intake!.companyName;
  if (system.startsWith("You rewrite one section")) {
    return { text: `Rewritten ${prompt.section} for ${company}. ${prompt.instruction ?? ""}`, conflicts: [], questions: [] };
  }
  return {
    introduction: `Thank you for your time. ${company} needs faster invoicing.`,
    projectScope: "The project covers invoicing.",
    recommendedApproach: "We would start with a review.",
    deliverables: "- A new invoicing process",
    conflicts: [],
    questions: /asking/i.test(company) ? [{ section: "projectScope", question: "Is payroll out of scope?" }] : [],
  };
}

function askClaude(body: { system: string; model: string; messages: { content: string }[] }) {
  const prompt = JSON.parse(body.messages[0]!.content) as Prompt;
  if (failsNow("claude", prompt.intake?.companyName ?? prompt.note ?? "")) {
    return Response.json({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } }, { status: 529 });
  }
  return Response.json({
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: body.model,
    content: [{ type: "text", text: JSON.stringify(writeAnswer(body.system, prompt)) }],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 10 },
  });
}

async function sendEmail(email: Email) {
  const request = email.subject.startsWith("Approval needed");
  // Longer than the app makes anyone wait.
  if (request && /slow/i.test(email.subject)) await new Promise((resolve) => setTimeout(resolve, 7_000));
  if (failsNow("email", email.recipients[0]!.address) || (request && failsNow("request", email.subject))) return Response.json({ message: "Mailbox busy" }, { status: 400 });
  emails.push(email);
  return Response.json({ data: { ref: `ref-${emails.length}` } });
}

globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  const { hostname } = new URL(request.url);
  if (hostname === "api.anthropic.com") return askClaude(await request.json());
  if (hostname === "api.ensend.co") return sendEmail(await request.json());
  throw new Error(`Browser tests must not call ${hostname}`);
};

/* The app, loaded only now that everything it uses is replaced */

const { app } = await import("../server/src/app.ts");
const { db } = await import("../server/src/db/index.ts");
const { users } = await import("../server/src/db/schema.ts");
const { hashPassword } = await import("../server/src/utils/passwords.ts");

const passwordHash = await hashPassword(PASSWORD);
await db.insert(users).values(Object.values(people).map((person) => ({ ...person, status: "active" as const, passwordHash })));

/** Holds requests, like a server that is still waking up. */
let awake = Promise.resolve();
let wake = () => {};

/* What tests can ask of this server */

const control = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname === "/emails") {
    const to = url.searchParams.get("to");
    res.end(JSON.stringify(emails.filter(({ recipients }) => recipients.some(({ address }) => address === to))));
  } else if (url.pathname === "/sleep") {
    awake = new Promise((resolve) => (wake = resolve));
    res.end();
  } else if (url.pathname === "/wake") {
    wake();
    res.end();
  } else if (url.pathname === "/expire-links") {
    await client.query(
      `update client_links set expires_at = now() - interval '1 minute' where version_id in
        (select version_id from client_links l join email_deliveries e on e.client_link_id = l.id where e.recipient = $1)`,
      [url.searchParams.get("to")],
    );
    res.end();
  } else {
    res.writeHead(404).end();
  }
});

createServer((req, res) => void awake.then(() => app(req, res))).listen(SERVER_PORT, () =>
  // Last, because Playwright waits for this address before it starts.
  control.listen(CONTROL_PORT),
);
