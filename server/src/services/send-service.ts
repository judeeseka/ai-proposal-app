import { and, eq, isNull, ne } from "drizzle-orm";
import { env } from "../config/env.js";
import { type Db, db } from "../db/index.js";
import { clientLinks, emailDeliveries, proposals, proposalVersions } from "../db/schema.js";
import { ConflictError, NotFoundError, UnprocessableEntityError } from "../utils/errors/http-error.js";
import { hashRequest } from "../utils/idempotency.js";
import { createToken } from "../utils/tokens.js";
import { logActivity } from "./activity-service.js";
import type { SessionUser } from "./auth-service.js";
import { deliver, type Delivery, type Email, findEarlierDelivery } from "./delivery-service.js";
import { proposalEmail } from "./proposal-email.js";
import { canSend } from "./proposal-policy.js";
import { latestVersion, requireEditable, touchProposal } from "./proposal-service.js";
import { isSending } from "./send-queries.js";

const LINK_MS = 7 * 24 * 60 * 60 * 1000;

/** Locks the proposal before its version, in the same order as creating a version. */
export async function lockLatest(tx: Db, proposalId: string) {
  await tx.select({ id: proposals.id }).from(proposals).where(eq(proposals.id, proposalId)).for("update");
  const [version] = await latestVersion(tx, proposalId).for("update");
  if (!version) throw new NotFoundError();
  return version;
}

/** Runs once the email service accepts the message, never before (PRD section 8). */
async function markSent(tx: Db, actor: SessionUser, proposalId: string, versionId: string, linkId: string) {
  await lockLatest(tx, proposalId);
  // Only now, so a resend that fails leaves the client's earlier link working.
  await tx
    .update(clientLinks)
    .set({ revokedAt: new Date() })
    .where(and(eq(clientLinks.versionId, versionId), ne(clientLinks.id, linkId), isNull(clientLinks.revokedAt)));
  const [sent] = await tx
    .update(proposalVersions)
    .set({ status: "sent" })
    .where(and(eq(proposalVersions.id, versionId), eq(proposalVersions.status, "approved")))
    .returning({ id: proposalVersions.id });
  await touchProposal(tx, proposalId);
  if (sent) await logActivity(tx, { actor: { type: "user", id: actor.id }, action: "proposal.sent", proposalId, versionId });
}

/** Emails the client a new link, the first time or again. The proposal is marked as sent only if that works. */
export async function sendProposal(user: SessionUser, proposalId: string, key: string): Promise<Delivery> {
  const request = { key, hash: hashRequest([user.id, "send-proposal", proposalId]) };
  const prepared = await db.transaction(async (tx): Promise<{ earlier: Delivery } | { email: Email }> => {
    const earlier = await findEarlierDelivery(tx, request);
    if (earlier) return { earlier: earlier.delivery };
    await requireEditable(user, proposalId, tx);
    const version = await lockLatest(tx, proposalId);
    if (!canSend(version.status)) {
      throw new ConflictError("Only an approved proposal can be sent.", "not_approved");
    }
    if (await isSending(tx, version.id)) {
      throw new ConflictError("This proposal is already being sent. Wait a minute, then check it.", "sending");
    }
    const { clientEmail, clientName, companyName, salespersonName } = version;
    if (!clientEmail) throw new UnprocessableEntityError("This proposal has no client email.", "no_client_email");

    const { token, tokenHash } = createToken();
    const [link] = await tx
      .insert(clientLinks)
      .values({ versionId: version.id, tokenHash, expiresAt: new Date(Date.now() + LINK_MS) })
      .returning({ id: clientLinks.id });
    const linkId = link!.id;
    const [delivery] = await tx
      .insert(emailDeliveries)
      .values({ kind: "proposal", clientLinkId: linkId, recipient: clientEmail, idempotencyKey: key, requestHash: request.hash })
      .returning({ id: emailDeliveries.id, idempotencyKey: emailDeliveries.idempotencyKey });
    return {
      email: {
        delivery: delivery!,
        to: { name: clientName ?? companyName ?? "", address: clientEmail },
        // The email invites questions, and the sender address may not be read.
        replyTo: user.email,
        // Browsers don't send the part after #, which keeps the token out of server logs.
        ...proposalEmail({ clientName, companyName, salespersonName, url: `${env.APP_URL}/p#${token}` }),
        log: { action: "proposal.email", proposalId, versionId: version.id },
        onSent: (sentTx) => markSent(sentTx, user, proposalId, version.id, linkId),
      },
    };
  });
  return "earlier" in prepared ? prepared.earlier : deliver({ type: "user", id: user.id }, prepared.email);
}

/** Ends the client's access at once (FR-21). The status stays, and a new link can be sent. */
export async function revokeLinks(user: SessionUser, proposalId: string) {
  await db.transaction(async (tx) => {
    await requireEditable(user, proposalId, tx);
    const version = await lockLatest(tx, proposalId);
    if (await isSending(tx, version.id)) {
      throw new ConflictError("This proposal is being sent. Wait a minute, then end the link.", "sending");
    }
    const revoked = await tx
      .update(clientLinks)
      .set({ revokedAt: new Date() })
      .where(and(eq(clientLinks.versionId, version.id), isNull(clientLinks.revokedAt)))
      .returning({ id: clientLinks.id });
    if (revoked.length === 0) throw new ConflictError("The client has no working link.", "no_link");
    await touchProposal(tx, proposalId);
    await logActivity(tx, {
      actor: { type: "user", id: user.id },
      action: "proposal.link_ended",
      proposalId,
      versionId: version.id,
      details: { linksRevoked: revoked.length },
    });
  });
}
