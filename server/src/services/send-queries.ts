import { and, desc, eq, isNotNull } from "drizzle-orm";
import type { Db } from "../db/index.js";
import { clientLinks, emailDeliveries } from "../db/schema.js";

/** Longer than the email service's timeout. A send still unfinished after this was interrupted, by a crash for example. */
const SEND_MS = 60_000;

/** A send that started before this has ended, whatever its record says. */
export const sendCutoff = () => new Date(Date.now() - SEND_MS);

const lastSend = (tx: Db, versionId: string) =>
  tx
    .select({
      status: emailDeliveries.status,
      error: emailDeliveries.error,
      errorRef: emailDeliveries.errorRef,
      createdAt: emailDeliveries.createdAt,
    })
    .from(emailDeliveries)
    .innerJoin(clientLinks, eq(clientLinks.id, emailDeliveries.clientLinkId))
    .where(and(eq(clientLinks.versionId, versionId), eq(emailDeliveries.kind, "proposal")))
    .orderBy(desc(emailDeliveries.createdAt))
    .limit(1);

/** Call with the version locked, so that no send can start after the answer. */
export async function isSending(tx: Db, versionId: string) {
  const [send] = await lastSend(tx, versionId);
  return send?.status === "pending" && send.createdAt > sendCutoff();
}

const interrupted = "Sending was interrupted. The message may still arrive.";

/** The client's answer to one version, whichever link they used. */
export async function findResponse(tx: Db, versionId: string) {
  const [response] = await tx
    .select({ decision: clientLinks.decision, comment: clientLinks.decisionReason, decidedAt: clientLinks.decidedAt })
    .from(clientLinks)
    .where(and(eq(clientLinks.versionId, versionId), isNotNull(clientLinks.decision)));
  return response ?? null;
}

/** What the proposal page shows about sending: the last attempt, the client's link and their answer. */
export async function getDelivery(tx: Db, versionId: string) {
  const [[send], [link], response] = await Promise.all([
    lastSend(tx, versionId),
    // The newest one that reached the client. A later attempt that failed doesn't replace it.
    tx
      .select({ expiresAt: clientLinks.expiresAt, revokedAt: clientLinks.revokedAt, sentAt: emailDeliveries.sentAt })
      .from(clientLinks)
      .innerJoin(emailDeliveries, eq(emailDeliveries.clientLinkId, clientLinks.id))
      .where(
        and(eq(clientLinks.versionId, versionId), eq(emailDeliveries.kind, "proposal"), eq(emailDeliveries.status, "sent")),
      )
      .orderBy(desc(clientLinks.createdAt))
      .limit(1),
    findResponse(tx, versionId),
  ]);
  const stale = send?.status === "pending" && send.createdAt <= sendCutoff();
  return {
    lastSend: send
      ? { status: stale ? "failed" : send.status, error: stale ? interrupted : send.error, errorRef: send.errorRef }
      : null,
    link: link
      ? {
          state: link.revokedAt ? "ended" : link.expiresAt <= new Date() ? "expired" : "live",
          expiresAt: link.expiresAt,
          sentAt: link.sentAt,
        }
      : null,
    response,
  };
}
