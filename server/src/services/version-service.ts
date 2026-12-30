import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "../db/index.js";
import { clientLinks, proposals, proposalVersions, sections } from "../db/schema.js";
import { ConflictError, NotFoundError } from "../utils/errors/http-error.js";
import { logActivity } from "./activity-service.js";
import type { SessionUser } from "./auth-service.js";
import { canRevise } from "./proposal-policy.js";
import { latestVersion, requireEditable, touchProposal } from "./proposal-service.js";
import { isSending } from "./send-queries.js";

/** Copies a finished version into a new draft and ends its client links (FR-18). The old version never changes. */
export async function createVersion(user: SessionUser, proposalId: string) {
  return db.transaction(async (tx) => {
    await requireEditable(user, proposalId, tx);
    // Locks the proposal too, because a second request must see the version that this one adds.
    await tx.select({ id: proposals.id }).from(proposals).where(eq(proposals.id, proposalId)).for("update");
    const [previous] = await latestVersion(tx, proposalId).for("update");
    if (!previous) throw new NotFoundError();
    if (!canRevise(previous.status)) {
      throw new ConflictError("Only an approved, sent or declined proposal can have a new version.", "not_revisable");
    }
    if (await isSending(tx, previous.id)) {
      throw new ConflictError("This proposal is being sent. Wait a minute, then try again.", "sending");
    }

    const [version] = await tx
      .insert(proposalVersions)
      .values({
        proposalId,
        versionNumber: previous.versionNumber + 1,
        createdBy: user.id,
        clientName: previous.clientName,
        clientEmail: previous.clientEmail,
        companyName: previous.companyName,
        dateOfCall: previous.dateOfCall,
        salespersonName: previous.salespersonName,
        clientNeedsSummary: previous.clientNeedsSummary,
        projectScope: previous.projectScope,
        goalsAndObjectives: previous.goalsAndObjectives,
        recommendedServices: previous.recommendedServices,
        proposedTimeline: previous.proposedTimeline,
        estimatedPricing: previous.estimatedPricing,
      })
      .returning({ id: proposalVersions.id, versionNumber: proposalVersions.versionNumber });
    const copied = await tx
      .select({
        kind: sections.kind,
        content: sections.content,
        warnings: sections.warnings,
        inputHash: sections.inputHash,
        edited: sections.edited,
      })
      .from(sections)
      .where(eq(sections.versionId, previous.id));
    if (copied.length > 0) {
      await tx.insert(sections).values(copied.map((section) => ({ ...section, versionId: version!.id })));
    }

    const versionIds = tx
      .select({ id: proposalVersions.id })
      .from(proposalVersions)
      .where(eq(proposalVersions.proposalId, proposalId));
    const revoked = await tx
      .update(clientLinks)
      .set({ revokedAt: new Date() })
      .where(and(inArray(clientLinks.versionId, versionIds), isNull(clientLinks.revokedAt)))
      .returning({ id: clientLinks.id });
    await touchProposal(tx, proposalId);
    await logActivity(tx, {
      actor: { type: "user", id: user.id },
      action: "proposal.version_created",
      proposalId,
      versionId: version!.id,
      details: { from: previous.versionNumber, linksRevoked: revoked.length },
    });
    return { versionNumber: version!.versionNumber };
  });
}
