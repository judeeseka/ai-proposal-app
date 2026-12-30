import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { EmailError, mailer } from "../config/mailer.js";
import { db } from "../db/index.js";
import { emailDeliveries } from "../db/schema.js";
import { describeError } from "../utils/errors/app-error.js";
import { logger } from "../utils/logger.js";
import { logActivity } from "./activity-service.js";

export type Email = {
  /** Saved before sending, so an interrupted send leaves a trace. */
  delivery: { id: string; idempotencyKey: string };
  to: { name: string; address: string };
  subject: string;
  html: string;
  log: { action: string; targetUserId: string; proposalId?: string; versionId?: string };
};

type Result = { status: "sent"; providerRef: string | null } | { status: "failed"; error: string; errorRef: string };

/** Call after the delivery row is committed. A failed send is recorded and returned, not thrown. */
export async function deliver(actor: { id: string }, { delivery, to, subject, html, log }: Email) {
  let result: Result;
  try {
    const { providerRef } = await mailer.send({ to, subject, html, idempotencyKey: delivery.idempotencyKey });
    result = { status: "sent", providerRef };
  } catch (error) {
    const errorRef = randomUUID();
    logger.error({ referenceId: errorRef, ...log, error: describeError(error) }, "Email failed");
    const message = error instanceof EmailError ? error.message : "The email could not be sent.";
    result = { status: "failed", error: message, errorRef };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(emailDeliveries)
      .set({ ...result, sentAt: result.status === "sent" ? new Date() : null })
      .where(eq(emailDeliveries.id, delivery.id));
    await logActivity(tx, {
      actor: { type: "user", id: actor.id },
      ...log,
      outcome: result.status === "sent" ? "success" : "failure",
      errorRef: result.status === "failed" ? result.errorRef : undefined,
    });
  });
  return result.status === "sent"
    ? { status: result.status }
    : { status: result.status, error: result.error, errorRef: result.errorRef };
}
