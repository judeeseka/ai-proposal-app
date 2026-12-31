import { app } from "./app.js";
import { env } from "./config/env.js";
import { flushMonitoring, startMonitoring } from "./config/monitoring.js";
import { closeDb, db, verifyDbConnection } from "./db/index.js";
import { findMissingMigrations } from "./db/migration-check.js";
import { stopGenerations } from "./services/generation-runner.js";
import { logger } from "./utils/logger.js";
import { reportError } from "./utils/report-error.js";

startMonitoring();

async function exitAfter(message: string, error: unknown): Promise<never> {
  reportError(message, error, {}, "fatal");
  await flushMonitoring();
  process.exit(1);
}

process.on("uncaughtException", (error) => void exitAfter("Uncaught exception", error));

try {
  await verifyDbConnection();
} catch (error) {
  await exitAfter("Could not reach the database", error);
}

// Migrations run by hand, so a forgotten one must stop the deploy instead of breaking requests.
try {
  const missing = await findMissingMigrations(db);
  if (missing.length > 0) throw new Error(`Run npm run db:migrate first. Missing: ${missing.join(", ")}`);
} catch (error) {
  await exitAfter("The database is not ready for this version", error);
}

const server = app.listen(env.PORT, (error) => {
  if (error) throw error;
  logger.info(`API listening on port ${env.PORT}`);
});

process.on("unhandledRejection", (reason) => {
  reportError("Unhandled rejection", reason, {}, "fatal");
  server.close(() => void flushMonitoring().then(() => process.exit(1)));
});

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    // Active runs are recorded as failed while the database is still open.
    const runsStopped = stopGenerations();
    server.close(() => void runsStopped.then(closeDb).then(flushMonitoring));
  });
}
