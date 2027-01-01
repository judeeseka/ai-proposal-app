import { app } from "./app.js";
import { env } from "./config/env.js";
import { closeDb, db, verifyDbConnection } from "./db/index.js";
import { findMissingMigrations } from "./db/migration-check.js";
import { deliveriesSettled } from "./services/delivery-service.js";
import { stopGenerations } from "./services/generation-runner.js";
import { describeError } from "./utils/errors/app-error.js";
import { logger } from "./utils/logger.js";

process.on("uncaughtException", (error) => {
  logger.fatal({ error: describeError(error) }, "Uncaught exception");
  process.exit(1);
});

try {
  await verifyDbConnection();
} catch (error) {
  logger.fatal({ error: describeError(error) }, "Could not reach the database");
  process.exit(1);
}

// Migrations run by hand, so a forgotten one must stop the deploy instead of breaking requests.
const missing = await findMissingMigrations(db);
if (missing.length > 0) {
  logger.fatal({ missing }, "The database is missing migrations. Run npm run db:migrate first");
  process.exit(1);
}

const server = app.listen(env.PORT, (error) => {
  if (error) throw error;
  logger.info(`API listening on port ${env.PORT}`);
});

process.on("unhandledRejection", (reason) => {
  logger.fatal({ error: describeError(reason) }, "Unhandled rejection");
  server.close(() => process.exit(1));
});

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    // Active runs are recorded as failed while the database is still open.
    const runsStopped = stopGenerations();
    server.close(() => void Promise.all([runsStopped, deliveriesSettled()]).then(closeDb));
  });
}
