import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { type Conflict, generationRuns } from "../db/schema.js";
import { ConflictError } from "../utils/errors/http-error.js";
import { logActivity } from "./activity-service.js";
import type { SessionUser } from "./auth-service.js";
import { latestRun } from "./generation-run-service.js";
import { lockDraft, touchProposal } from "./proposal-service.js";

const isSame = (a: Conflict, b: Conflict) =>
  a.field === b.field && a.formValue === b.formValue && a.materialValue === b.materialValue && a.source === b.source;

/** A new draft can report the same disagreement, which stays settled. */
export const carryCheckedConflicts = (found: Conflict[], earlier: Conflict[]) =>
  found.map((conflict) =>
    earlier.some((item) => item.checked && isSame(item, conflict)) ? { ...conflict, checked: true } : conflict,
  );

/** Settles one place where material disagrees with the intake (FR-14). */
export async function checkConflict(user: SessionUser, proposalId: string, conflict: Conflict) {
  await db.transaction(async (tx) => {
    const version = await lockDraft(tx, user, proposalId);
    const { draftedFrom } = await latestRun(tx, version.id);
    if (!draftedFrom?.conflicts.some((item) => isSame(item, conflict))) {
      throw new ConflictError("That warning is no longer there. Reload the page.", "no_warning");
    }
    await tx
      .update(generationRuns)
      .set({ conflicts: draftedFrom.conflicts.map((item) => (isSame(item, conflict) ? { ...item, checked: true } : item)) })
      .where(eq(generationRuns.id, draftedFrom.id));
    await touchProposal(tx, proposalId);
    await logActivity(tx, {
      actor: { type: "user", id: user.id },
      action: "proposal.warning_checked",
      proposalId,
      versionId: version.id,
    });
  });
}
