import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { proposalVersions, sections } from "../db/schema.js";
import { describeError } from "../utils/errors/app-error.js";
import { ConflictError, DocumentError, NotFoundError } from "../utils/errors/http-error.js";
import { logger } from "../utils/logger.js";
import { type Actor, logActivity } from "./activity-service.js";
import type { SessionUser } from "./auth-service.js";
import { renderPdf } from "./pdf-template.js";
import { buildDocument } from "./proposal-document.js";
import { isFinal } from "./proposal-policy.js";
import { findProposal } from "./proposal-service.js";

/** Changes nothing on failure, so the approval stands and the download can be tried again. */
export async function createPdf(actor: Actor, version: typeof proposalVersions.$inferSelect) {
  const draft = await db.select().from(sections).where(eq(sections.versionId, version.id));
  try {
    return await renderPdf(buildDocument(version, draft));
  } catch (error) {
    const errorRef = randomUUID();
    const target = { proposalId: version.proposalId, versionId: version.id };
    logger.error({ referenceId: errorRef, ...target, error: describeError(error) }, "PDF failed");
    try {
      await logActivity(db, { actor, action: "proposal.pdf", outcome: "failure", errorRef, ...target });
    } catch (logError) {
      // The user still gets the reference that leads to the first failure.
      logger.error({ referenceId: errorRef, ...target, error: describeError(logError) }, "PDF failure could not be saved");
    }
    throw new DocumentError(errorRef);
  }
}

/** The latest version, unless one is named. */
export async function getProposalPdf(user: SessionUser, proposalId: string, versionNumber?: number) {
  await findProposal(db, user, proposalId);
  const [version] = await db
    .select()
    .from(proposalVersions)
    .where(
      and(
        eq(proposalVersions.proposalId, proposalId),
        versionNumber ? eq(proposalVersions.versionNumber, versionNumber) : undefined,
      ),
    )
    .orderBy(desc(proposalVersions.versionNumber))
    .limit(1);
  if (!version) throw new NotFoundError();
  if (!isFinal(version.status)) {
    throw new ConflictError("The PDF is available once the proposal is approved.", "not_approved");
  }
  return createPdf({ type: "user", id: user.id }, version);
}
