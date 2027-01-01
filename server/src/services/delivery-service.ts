import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { EmailError, mailer } from "../config/mailer.js";
import { type Db, db } from "../db/index.js";
import { emailDeliveries } from "../db/schema.js";
import { describeError } from "../utils/errors/app-error.js";
import { UnprocessableEntityError } from "../utils/errors/http-error.js";
import { logger } from "../utils/logger.js";
import { type Actor, logActivity } from "./activity-service.js";

export type Email = {
  /** Saved before sending, so an interrupted send leaves a trace. */
  delivery: { id: string; idempotencyKey: string };
  senderName: string;
  to: { name: string; address: string };
  replyTo?: string;
  subject: string;
  html: string;
  log: { action: string; targetUserId?: string; proposalId?: string; versionId?: string };
  /** Changes that depend on the email being accepted. Saved together with the result. */
  onSent?: (tx: Db) => Promise<void>;
};

type Result = { status: "sent"; providerRef: string | null } | { status: "failed"; error: string; errorRef: string };

/** What the person who asked for the email is told. */
export type Delivery = { status: "pending" | "sent" | "failed"; error?: string | null; errorRef?: string | null };

/** How long a person waits for the email service. Most messages take a second or two. */
const WAIT_MS = 5_000;

const unfinished = new Set<Promise<Delivery>>();

/** Resolves when no email is being sent. Call before closing the database. */
export const deliveriesSettled = async () => void (await Promise.allSettled(unfinished));

/**
 * Call after the delivery row is committed. A failed send is recorded and returned, not thrown.
 * A slow one is returned as pending and finishes in the background, because slow doesn't mean failed.
 */
export async function deliver(actor: Actor, email: Email): Promise<Delivery> {
  const work = sendAndRecord(actor, email);
  unfinished.add(work);
  const forget = () => void unfinished.delete(work);
  work.then(forget, forget);

  let timer: NodeJS.Timeout | undefined;
  const tooSlow = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), WAIT_MS);
  });
  const result = await Promise.race([work, tooSlow]).finally(() => clearTimeout(timer));
  if (result) return result;
  // Nobody is left to tell, so the log is the only place for this.
  work.catch((error: unknown) => {
    logger.error({ referenceId: randomUUID(), ...email.log, error: describeError(error) }, "Email result was not saved");
  });
  return { status: "pending" };
}

async function sendAndRecord(actor: Actor, { delivery, senderName, to, replyTo, subject, html, log, onSent }: Email): Promise<Delivery> {
  let result: Result;
  try {
    const { providerRef } = await mailer.send({
      senderName,
      to,
      replyTo,
      subject,
      html,
      idempotencyKey: delivery.idempotencyKey,
    });
    result = { status: "sent", providerRef };
  } catch (error) {
    const errorRef = randomUUID();
    logger.error({ referenceId: errorRef, ...log, error: describeError(error) }, "Email failed");
    const message = error instanceof EmailError ? error.message : "The email could not be sent.";
    result = { status: "failed", error: message, errorRef };
  }

  await db.transaction(async (tx) => {
    // First, so that it takes its locks in the same order as every other change to a proposal.
    if (result.status === "sent") await onSent?.(tx);
    await tx
      .update(emailDeliveries)
      .set({ ...result, sentAt: result.status === "sent" ? new Date() : null })
      .where(eq(emailDeliveries.id, delivery.id));
    await logActivity(tx, {
      actor,
      ...log,
      outcome: result.status === "sent" ? "success" : "failure",
      errorRef: result.status === "failed" ? result.errorRef : undefined,
    });
  });
  return result.status === "sent"
    ? { status: result.status }
    : { status: result.status, error: result.error, errorRef: result.errorRef };
}

/** Runs after a change is saved. A failed email is recorded and counted, and never undoes the change. */
export async function notify(actor: Actor, emails: Email[]) {
  const results = await Promise.all(
    emails.map((email) =>
      deliver(actor, email).catch((error: unknown) => {
        const errorRef = randomUUID();
        logger.error({ referenceId: errorRef, ...email.log, error: describeError(error) }, "Email result was not saved");
        return { status: "failed" as const, errorRef };
      }),
    ),
  );
  const failed = results.filter((result) => result.status === "failed");
  const pending = results.filter((result) => result.status === "pending").length;
  return {
    sent: results.length - failed.length - pending,
    pending,
    failed: failed.length,
    errorRef: failed[0]?.errorRef ?? null,
  };
}

/**
 * Call first in the transaction. The lock makes a duplicate wait for the original to commit,
 * then this returns what the original recorded so nothing is sent twice.
 */
export async function findEarlierDelivery(tx: Db, request: { key: string; hash: string }) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${request.key}, 0))`);
  const [earlier] = await tx.select().from(emailDeliveries).where(eq(emailDeliveries.idempotencyKey, request.key));
  if (!earlier) return null;
  if (earlier.requestHash !== request.hash) {
    throw new UnprocessableEntityError("That Idempotency-Key was already used for another request.", "key_reused");
  }
  const { userTokenId, status, error, errorRef } = earlier;
  const delivery: Delivery = status === "failed" ? { status, error, errorRef } : { status };
  return { userTokenId, delivery };
}
