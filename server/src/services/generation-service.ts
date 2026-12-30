import { and, eq, sql } from "drizzle-orm";
import { claude } from "../config/claude.js";
import { db } from "../db/index.js";
import { type SectionKind, sections } from "../db/schema.js";
import { ConflictError } from "../utils/errors/http-error.js";
import type { SessionUser } from "./auth-service.js";
import { askClaude } from "./claude-service.js";
import { createSectionCheck, findUnmarkedGap, findWarnings, hasMarker } from "./draft-checks.js";
import {
  type Draft,
  draftPrompt,
  draftSchema,
  draftSections,
  fieldLabels,
  materialRef,
  regenerationPrompt,
  regenerationSchema,
  type Regenerated,
  sectionKinds,
  toDraftSection,
} from "./generation-prompts.js";
import { hashInputs } from "./generation-run-service.js";
import { finishRun, logCall, type Material, type Run, startRun } from "./generation-runner.js";
import { isUsed } from "./material-queries.js";
import { touchProposal } from "./proposal-service.js";
import { noCandidate } from "./section-service.js";

export const startGeneration = (user: SessionUser, proposalId: string, replace: boolean) =>
  startRun(user, proposalId, {
    async prepare(tx, version) {
      const existing = await tx.$count(sections, eq(sections.versionId, version.id));
      if (existing > 0 && !replace) {
        throw new ConflictError("This proposal already has a draft. Confirm that you want to replace it.", "has_draft");
      }
      return async (run, materials, signal) => {
        const used = materials.filter(isUsed);
        const draft = await askClaude(claude, {
          ...draftPrompt(run.version, used),
          schema: draftSchema,
          check: (output) => findUnmarkedGap(output, run.version, used) && "a gap has no marker",
          signal,
          onCall: (call) => logCall(run, "draft", call),
        });
        await saveDraft(run, draft, materials);
      };
    },
  });

/** Writes one section again. The result waits beside the current text until someone chooses (FR-13). */
export const startRegeneration = (
  user: SessionUser,
  proposalId: string,
  kind: SectionKind,
  instruction: string | null,
) =>
  startRun(user, proposalId, {
    section: kind,
    instruction,
    async prepare(tx, version) {
      const rows = await tx.select().from(sections).where(eq(sections.versionId, version.id));
      const current = rows.find((row) => row.kind === kind);
      if (!current) throw new ConflictError("Generate a draft first.", "no_draft");
      const name = toDraftSection(kind);
      const text = Object.fromEntries(rows.map((row) => [toDraftSection(row.kind), row.content]));
      // The salesperson may have supplied the missing answer in the text or the instruction.
      const mayFillGap = instruction !== null || !hasMarker(current.content);
      return async (run, materials, signal) => {
        const used = materials.filter(isUsed);
        const output = await askClaude(claude, {
          ...regenerationPrompt(run.version, used, { section: name, currentText: text, instruction }),
          schema: regenerationSchema,
          check: (output) =>
            !mayFillGap && findUnmarkedGap({ [name]: output.text }, run.version, used)
              ? "a gap has no marker"
              : undefined,
          signal,
          onCall: (call) => logCall(run, "regeneration", call),
        });
        await saveCandidate(run, kind, output, materials);
      };
    },
  });

/** Claude cites material by reference. People need its name. */
function nameSource(source: string, used: Material[]) {
  const item = used.find((_, i) => materialRef(i) === source.trim());
  if (!item) return "supporting material";
  if (item.filename) return item.filename;
  const words = item.extractedText.split(/\s+/);
  return `pasted text “${words.slice(0, 5).join(" ").slice(0, 60)}${words.length > 5 ? "…" : ""}”`;
}

async function saveDraft(run: Run, draft: Draft, materials: Material[]) {
  const used = materials.filter(isUsed);
  const conflicts = draft.conflicts.map((conflict) => ({ ...conflict, source: nameSource(conflict.source, used) }));
  const warnings = findWarnings(draft, run.version, used);
  const inputHash = hashInputs(run.version, materials);
  const rows = draftSections.map((name) => ({
    versionId: run.version.id,
    kind: sectionKinds[name],
    inputHash,
    content: draft[name],
    warnings: warnings[name],
  }));
  await db.transaction(async (tx) => {
    await finishRun(tx, run, { status: "succeeded", conflicts, inputHash });
    await tx
      .insert(sections)
      .values(rows)
      .onConflictDoUpdate({
        target: [sections.versionId, sections.kind],
        set: {
          content: sql`excluded.content`,
          warnings: sql`excluded.warnings`,
          inputHash: sql`excluded.input_hash`,
          edited: false,
          revision: sql`${sections.revision} + 1`,
          ...noCandidate,
          updatedAt: new Date(),
        },
      });
    await touchProposal(tx, run.version.proposalId);
  });
}

async function saveCandidate(run: Run, kind: SectionKind, output: Regenerated, materials: Material[]) {
  const used = materials.filter(isUsed);
  const inputHash = hashInputs(run.version, materials);
  const conflicts = output.conflicts.map(({ field, formValue, materialValue, source }) => ({
    code: "conflict",
    message: `${fieldLabels[field]} is “${formValue}” in the intake but “${materialValue}” in ${nameSource(source, used)}. This text follows the intake.`,
  }));
  const check = createSectionCheck(run.version, used);
  await db.transaction(async (tx) => {
    await finishRun(tx, run, { status: "succeeded", inputHash });
    await tx
      .update(sections)
      .set({
        candidateContent: output.text,
        candidateWarnings: [...conflicts, ...check(toDraftSection(kind), output.text)],
        candidateInputHash: inputHash,
        revision: sql`${sections.revision} + 1`,
      })
      .where(and(eq(sections.versionId, run.version.id), eq(sections.kind, kind)));
    await touchProposal(tx, run.version.proposalId);
  });
}
