import { and, eq, sql } from "drizzle-orm";
import { claude } from "../config/claude.js";
import { db } from "../db/index.js";
import { type SectionKind, sections } from "../db/schema.js";
import { ConflictError } from "../utils/errors/http-error.js";
import type { SessionUser } from "./auth-service.js";
import { askClaude } from "./claude-service.js";
import { carryCheckedConflicts } from "./conflict-service.js";
import { carryChecked, createSectionCheck, findWarnings, settledQuestions, toWarnings } from "./draft-checks.js";
import {
  type Draft,
  type DraftSection,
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
import { hashInputs, latestRun } from "./generation-run-service.js";
import { finishRun, logCall, type Material, type Run, startRun } from "./generation-runner.js";
import { isUsed } from "./material-queries.js";
import { touchProposal } from "./proposal-service.js";
import { noCandidate } from "./section-service.js";

export const startGeneration = (user: SessionUser, proposalId: string, replace: boolean) =>
  startRun(user, proposalId, {
    async prepare(tx, version) {
      const existing = await tx.select().from(sections).where(eq(sections.versionId, version.id));
      if (existing.length > 0 && !replace) {
        throw new ConflictError("This proposal already has a draft. Confirm that you want to replace it.", "has_draft");
      }
      return async (run, materials, signal) => {
        const used = materials.filter(isUsed);
        const draft = await askClaude(claude, {
          ...draftPrompt(run.version, used, existing.flatMap(({ warnings }) => settledQuestions(warnings))),
          schema: draftSchema,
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
      if (!rows.some((row) => row.kind === kind)) throw new ConflictError("Generate a draft first.", "no_draft");
      const name = toDraftSection(kind);
      const text = Object.fromEntries(rows.map((row) => [toDraftSection(row.kind), row.content]));
      return async (run, materials, signal) => {
        const used = materials.filter(isUsed);
        const output = await askClaude(claude, {
          ...regenerationPrompt(run.version, used, {
            section: name,
            currentText: text,
            instruction,
            settledQuestions: rows.flatMap(({ warnings }) => settledQuestions(warnings)),
          }),
          schema: regenerationSchema,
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
  // Edits are refused during a run, so these are still what the salesperson settled.
  const existing = await db.select().from(sections).where(eq(sections.versionId, run.version.id));
  const { draftedFrom } = await latestRun(db, run.version.id);
  const settled = (name: DraftSection) => existing.find(({ kind }) => kind === sectionKinds[name])?.warnings ?? [];
  const rows = draftSections.map((name) => ({
    versionId: run.version.id,
    kind: sectionKinds[name],
    inputHash,
    content: draft[name],
    warnings: carryChecked(warnings[name], settled(name)),
  }));
  await db.transaction(async (tx) => {
    await finishRun(tx, run, {
      status: "succeeded",
      conflicts: carryCheckedConflicts(conflicts, draftedFrom?.conflicts ?? []),
      inputHash,
    });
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
  const isSection = and(eq(sections.versionId, run.version.id), eq(sections.kind, kind));
  const [current] = await db.select({ warnings: sections.warnings }).from(sections).where(isSection);
  const found = [...conflicts, ...check(toDraftSection(kind), output.text), ...toWarnings(output.questions)];
  await db.transaction(async (tx) => {
    await finishRun(tx, run, { status: "succeeded", inputHash });
    await tx
      .update(sections)
      .set({
        candidateContent: output.text,
        candidateWarnings: carryChecked(found, current?.warnings ?? []),
        candidateInputHash: inputHash,
        revision: sql`${sections.revision} + 1`,
      })
      .where(isSection);
    await touchProposal(tx, run.version.proposalId);
  });
}
