import * as Sentry from "@sentry/node";
import { describeError } from "./errors/app-error.js";
import { logger } from "./logger.js";

type Context = { referenceId?: string; [key: string]: unknown };

/** What may leave the server with an error. Everything else stays in the log. */
const sharedFields = ["action", "method", "path", "status", "code", "proposalId", "versionId"];

/** Logs an unexpected failure and sends it to Sentry, under the reference the user sees. */
export function reportError(message: string, error: unknown, context: Context = {}, level: "error" | "fatal" = "error") {
  // Drizzle's own message holds query parameters, so only this description is ever passed on.
  const described = describeError(error);
  logger[level]({ ...context, error: described }, message);

  const safe = new Error(String(described.message));
  safe.name = String(described.name ?? "Error");
  safe.stack = typeof described.stack === "string" ? described.stack : undefined;
  Sentry.captureException(safe, {
    level,
    tags: { referenceId: context.referenceId, failure: message },
    extra: {
      ...Object.fromEntries(sharedFields.flatMap((key) => (key in context ? [[key, context[key]]] : []))),
      errorCode: described.code,
      constraint: described.constraint,
    },
  });
}
