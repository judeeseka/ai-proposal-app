import { and, eq } from "drizzle-orm";
import { type Db, db } from "../db/index.js";
import { type SectionKind, sections } from "../db/schema.js";
import { ConflictError, NotFoundError } from "../utils/errors/http-error.js";
import type { ChooseTextRequest, UpdateSectionRequest } from "../utils/validators.js";
import { logActivity } from "./activity-service.js";
import type { SessionUser } from "./auth-service.js";
import { createSectionCheck } from "./draft-checks.js";
import { toDraftSection } from "./generation-prompts.js";
import { hashInputs } from "./generation-run-service.js";
import { isUsed, loadMaterials } from "./material-queries.js";
import { lockDraft, touchProposal } from "./proposal-service.js";

type Section = typeof sections.$inferSelect;
type Version = Awaited<ReturnType<typeof lockDraft>>;

/** Clears regenerated text that was kept, discarded or replaced. */
export const noCandidate = { candidateContent: null, candidateWarnings: [], candidateInputHash: null };

/** Locks the draft, makes one change to a section and logs it without its text. */
async function changeSection(
  user: SessionUser,
  proposalId: string,
  { kind, revision }: { kind: SectionKind; revision: number },
  action: string,
  change: (tx: Db, section: Section, version: Version) => Promise<Partial<typeof sections.$inferInsert>>,
) {
  await db.transaction(async (tx) => {
    const version = await lockDraft(tx, user, proposalId);
    const [section] = await tx
      .select()
      .from(sections)
      .where(and(eq(sections.versionId, version.id), eq(sections.kind, kind)));
    if (!section) throw new NotFoundError();
    if (section.revision !== revision) {
      throw new ConflictError(
        "This section changed since you opened it. Copy anything you want to keep, then look at the latest text.",
        "stale_section",
      );
    }
    const values = await change(tx, section, version);
    await tx
      .update(sections)
      .set({ ...values, revision: section.revision + 1 })
      .where(eq(sections.id, section.id));
    await touchProposal(tx, proposalId);
    await logActivity(tx, {
      actor: { type: "user", id: user.id },
      action,
      proposalId,
      versionId: version.id,
      details: { section: kind },
    });
  });
}

export const updateSection = (
  user: SessionUser,
  { id, kind }: UpdateSectionRequest["params"],
  { content, revision }: UpdateSectionRequest["body"],
) =>
  changeSection(user, id, { kind, revision }, "proposal.section_edited", async (tx, section, version) => {
    if (section.candidateContent !== null) {
      throw new ConflictError("Choose between the current and new text first.", "candidate_waiting");
    }
    const materials = await loadMaterials(tx, id);
    const check = createSectionCheck(version, materials.filter(isUsed));
    return {
      content,
      // Saving is the confirmation that this warning asks for.
      warnings: check(toDraftSection(kind), content).filter(({ code }) => code !== "from_material"),
      inputHash: hashInputs(version, materials),
      edited: section.edited || content !== section.content,
    };
  });

/** Keeps the regenerated text or the current one (FR-13). */
export const chooseText = (
  user: SessionUser,
  { id, kind }: ChooseTextRequest["params"],
  { choice, revision }: ChooseTextRequest["body"],
) =>
  changeSection(
    user,
    id,
    { kind, revision },
    choice === "keep" ? "proposal.candidate_kept" : "proposal.candidate_discarded",
    async (_tx, section) => {
      if (section.candidateContent === null) throw new ConflictError("There is no new text to choose.", "no_candidate");
      return choice === "discard"
        ? noCandidate
        : {
            content: section.candidateContent,
            warnings: section.candidateWarnings,
            inputHash: section.candidateInputHash,
            edited: false,
            ...noCandidate,
          };
    },
  );
