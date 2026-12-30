import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { type Db, db } from "../db/index.js";
import { clientLinks, emailDeliveries, proposals, proposalVersions, sections, users } from "../db/schema.js";
import { ConflictError, NotFoundError } from "../utils/errors/http-error.js";
import { proposalUrl } from "../utils/proposal-url.js";
import { hashToken } from "../utils/tokens.js";
import type { ClientDecisionRequest } from "../utils/validators.js";
import { type Actor, logActivity } from "./activity-service.js";
import { clientResponseEmail } from "./approval-email.js";
import { type Email, notify } from "./delivery-service.js";
import { createPdf } from "./pdf-service.js";
import { buildDocument } from "./proposal-document.js";
import { canSend } from "./proposal-policy.js";
import { touchProposal } from "./proposal-service.js";
import { findResponse } from "./send-queries.js";
import { lockLatest } from "./send-service.js";

const client: Actor = { type: "client" };

/** Only someone with a real token learns why it stopped working. */
async function findLiveLink(tx: Db, token: string) {
  const [found] = await tx
    .select({ link: clientLinks, version: proposalVersions })
    .from(clientLinks)
    .innerJoin(proposalVersions, eq(proposalVersions.id, clientLinks.versionId))
    .where(eq(clientLinks.tokenHash, hashToken(token)));
  if (!found) {
    throw new NotFoundError("This link isn't valid. Open the whole link from the email.", "bad_link");
  }
  if (found.link.revokedAt) {
    throw new NotFoundError(
      "This link no longer works. Use the link in the latest email, or reply to it and ask for a new one.",
      "link_ended",
    );
  }
  if (found.link.expiresAt <= new Date()) {
    throw new NotFoundError("This link has expired. Reply to the email to ask for a new one.", "link_expired");
  }
  return found;
}

/** Records nothing. Opening the link is never a decision (FR-22). */
export async function viewProposal(token: string) {
  const { version } = await findLiveLink(db, token);
  const [draft, response] = await Promise.all([
    db.select().from(sections).where(eq(sections.versionId, version.id)),
    findResponse(db, version.id),
  ]);
  return { document: buildDocument(version, draft), response };
}

export async function getClientPdf(token: string) {
  const { version } = await findLiveLink(db, token);
  return createPdf(client, version);
}

/** Accepts one answer per version (FR-22). Repeating it, after a lost connection for example, changes nothing. */
export async function respond({ token, decision, comment }: ClientDecisionRequest["body"]) {
  const { version: linked } = await findLiveLink(db, token);
  const { proposalId } = linked;
  const emails = await db.transaction(async (tx): Promise<Email[]> => {
    const version = await lockLatest(tx, proposalId);
    // Checked again under the lock, because the owner may have ended the link or created a new version.
    const { link } = await findLiveLink(tx, token);
    const earlier = await findResponse(tx, link.versionId);
    if (earlier) {
      if (earlier.decision === decision) return [];
      throw new ConflictError(`This proposal was already ${earlier.decision}. Reply to the email to change that.`, "answered");
    }
    if (version.id !== link.versionId || !canSend(version.status)) {
      throw new ConflictError("This proposal can't be answered now. Reply to the email to ask why.", "not_sent");
    }

    const target = { proposalId, versionId: version.id };
    if (version.status === "approved") {
      // The email service didn't confirm the message, but the client has the link, so it arrived.
      await tx.update(proposalVersions).set({ status: "sent" }).where(eq(proposalVersions.id, version.id));
      await logActivity(tx, { actor: { type: "system" }, action: "proposal.sent", ...target, details: { confirmedBy: "client" } });
    }
    await tx
      .update(clientLinks)
      .set({ decision, decisionReason: comment, decidedAt: new Date() })
      .where(eq(clientLinks.id, link.id));
    await tx.update(proposalVersions).set({ status: decision }).where(eq(proposalVersions.id, version.id));
    await touchProposal(tx, proposalId);
    await logActivity(tx, { actor: client, action: `proposal.${decision}`, ...target });

    const [owner] = await tx
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .innerJoin(proposals, eq(proposals.ownerId, users.id))
      .where(and(eq(proposals.id, proposalId), eq(users.status, "active")));
    if (!owner) return [];
    const [delivery] = await tx
      .insert(emailDeliveries)
      .values({ kind: "client_response", clientLinkId: link.id, recipient: owner.email, idempotencyKey: randomUUID() })
      .returning({ id: emailDeliveries.id, idempotencyKey: emailDeliveries.idempotencyKey });
    return [
      {
        delivery: delivery!,
        to: { name: owner.name, address: owner.email },
        ...clientResponseEmail({
          name: owner.name,
          clientName: version.clientName,
          companyName: version.companyName,
          decision,
          hasComment: comment !== null,
          url: proposalUrl(proposalId),
        }),
        log: { action: "proposal.client_response_email", targetUserId: owner.id, ...target },
      },
    ];
  });
  // Recorded if it fails. The client's answer is saved either way, so they aren't told.
  await notify(client, emails);
  return { response: await findResponse(db, linked.id) };
}
