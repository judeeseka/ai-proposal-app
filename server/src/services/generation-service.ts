import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { claude, ClaudeError } from "../config/claude.js";
import { type Db, db } from "../db/index.js";
import {
  type Conflict,
  generationLogs,
  generationRuns,
  proposalVersions,
  sectionKind,
  sections,
  supportingFiles,
} from "../db/schema.js";
import { describeError } from "../utils/errors/app-error.js";
import { ConflictError, UnprocessableEntityError } from "../utils/errors/http-error.js";
import { logger } from "../utils/logger.js";
import { logActivity } from "./activity-service.js";
import type { SessionUser } from "./auth-service.js";
import { askClaude, type CallResult } from "./claude-service.js";
import { type DraftSection, findUnmarkedGap, findWarnings } from "./draft-checks.js";
import {
  type Draft,
  draftPrompt,
  draftSchema,
  materialRef,
  relevancePrompt,
  relevanceSchema,
} from "./generation-prompts.js";
import { hashInputs, INTERRUPTED } from "./generation-run-service.js";
import { isUsed, needsDecision } from "./material-queries.js";
import { lockDraft, touchProposal } from "./proposal-service.js";

/** Covers a whole run, including the relevance check and any retry. */
const RUN_TIMEOUT_MS = 90_000;

type Version = typeof proposalVersions.$inferSelect;
type Material = typeof supportingFiles.$inferSelect;
/** Edits are refused during a run, so the intake and material it starts with stay current. */
type Run = { id: string; errorRef: string; userId: string; version: Version; materials: Material[] };

const required = {
  clientName: "client name",
  companyName: "company name",
  dateOfCall: "date of call",
  salespersonName: "salesperson name",
  clientNeedsSummary: "client needs",
} as const;

const kinds: Record<DraftSection, (typeof sectionKind.enumValues)[number]> = {
  introduction: "introduction",
  projectScope: "project_scope",
  recommendedApproach: "recommended_approach",
  deliverables: "deliverables",
};

const active = new Set<Promise<void>>();
const shutdown = new AbortController();

/** Resolves when no run is active. */
export const generationsSettled = async () => void (await Promise.all(active));

/** Call before closing the database. */
export function stopGenerations() {
  shutdown.abort();
  return generationsSettled();
}

export async function startGeneration(user: SessionUser, proposalId: string, replace: boolean) {
  const run = await db.transaction(async (tx) => {
    const version = await lockDraft(tx, user, proposalId);
    const missing = Object.entries(required).flatMap(([key, label]) =>
      version[key as keyof typeof required] ? [] : [label],
    );
    if (missing.length > 0) {
      throw new UnprocessableEntityError(`Fill in the ${missing.join(", ")} first.`, "intake_incomplete");
    }
    const existing = await tx.$count(sections, eq(sections.versionId, version.id));
    if (existing > 0 && !replace) {
      throw new ConflictError("This proposal already has a draft. Confirm that you want to replace it.", "has_draft");
    }
    const materials = await tx
      .select()
      .from(supportingFiles)
      .where(eq(supportingFiles.proposalId, proposalId))
      .orderBy(asc(supportingFiles.createdAt), asc(supportingFiles.id));
    const [row] = await tx
      .insert(generationRuns)
      .values({ proposalId, versionId: version.id, userId: user.id, startedAt: new Date() })
      .returning({ id: generationRuns.id });
    await logActivity(tx, {
      actor: { type: "user", id: user.id },
      action: "proposal.generation_started",
      proposalId,
      versionId: version.id,
    });
    return { id: row!.id, errorRef: randomUUID(), userId: user.id, version, materials } satisfies Run;
  });

  const work = generate(run);
  active.add(work);
  void work.finally(() => active.delete(work));
  return { runId: run.id };
}

/** Never rejects: a failure is recorded on the run. */
async function generate(run: Run) {
  try {
    const signal = AbortSignal.any([AbortSignal.timeout(RUN_TIMEOUT_MS), shutdown.signal]);
    const materials = await labelMaterials(run, signal);
    if (materials.some(needsDecision)) {
      await db.transaction((tx) => finishRun(tx, run, { status: "needs_review" }));
      return;
    }
    const used = materials.filter(isUsed);
    const draft = await askClaude(claude, {
      ...draftPrompt(run.version, used),
      schema: draftSchema,
      check: (output) => findUnmarkedGap(output, run.version, used) && "a gap has no marker",
      signal,
      onCall: (call) => logCall(run, "draft", call),
    });
    await saveDraft(run, draft, materials);
  } catch (error) {
    await recordFailure(run, error);
  }
}

/** Labels new material and returns all of it, up to date (FR-5b). */
async function labelMaterials(run: Run, signal: AbortSignal): Promise<Material[]> {
  const unlabelled = run.materials.filter((item) => item.relevance === null);
  if (unlabelled.length === 0) return run.materials;

  const refs = unlabelled.map((_, i) => materialRef(i));
  const { items } = await askClaude(claude, {
    ...relevancePrompt(run.version, unlabelled),
    schema: relevanceSchema,
    check: ({ items }) =>
      items.length === refs.length && refs.every((ref) => items.some((item) => item.ref === ref))
        ? undefined
        : "items don't match the material",
    signal,
    onCall: (call) => logCall(run, "relevance_check", call),
  });

  const labels = new Map(
    items.map(({ ref, relevance, reason, otherClients }) => [
      unlabelled[refs.indexOf(ref)]!.id,
      { relevance, relevanceReason: reason, otherClients },
    ]),
  );
  await db.transaction(async (tx) => {
    for (const [id, label] of labels) await tx.update(supportingFiles).set(label).where(eq(supportingFiles.id, id));
  });
  return run.materials.map((item) => ({ ...item, ...labels.get(item.id) }));
}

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
  const rows = (Object.keys(kinds) as DraftSection[]).map((name) => ({
    versionId: run.version.id,
    kind: kinds[name],
    content: draft[name],
    warnings: warnings[name],
  }));
  await db.transaction(async (tx) => {
    await finishRun(tx, run, { status: "succeeded", conflicts, inputHash: hashInputs(run.version, materials) });
    await tx
      .insert(sections)
      .values(rows)
      .onConflictDoUpdate({
        target: [sections.versionId, sections.kind],
        set: {
          content: sql`excluded.content`,
          warnings: sql`excluded.warnings`,
          candidateContent: null,
          updatedAt: new Date(),
        },
      });
    await touchProposal(tx, run.version.proposalId);
  });
}

type Outcome =
  | { status: "succeeded"; conflicts: Conflict[]; inputHash: string }
  | { status: "needs_review" }
  | { status: "failed"; error: string; errorRef: string };

/** Throws if the run was already closed, so a late result can't overwrite newer work. */
async function finishRun(tx: Db, run: Run, outcome: Outcome) {
  const [row] = await tx
    .update(generationRuns)
    .set({ ...outcome, finishedAt: new Date() })
    .where(and(eq(generationRuns.id, run.id), eq(generationRuns.status, "running")))
    .returning({ id: generationRuns.id });
  if (!row) throw new Error("The run was already closed");
  await logActivity(tx, {
    actor: { type: "user", id: run.userId },
    action: "proposal.generation",
    outcome: outcome.status === "failed" ? "failure" : "success",
    proposalId: run.version.proposalId,
    versionId: run.version.id,
    errorRef: outcome.status === "failed" ? outcome.errorRef : undefined,
    details: { result: outcome.status },
  });
}

async function recordFailure(run: Run, error: unknown) {
  const context = { referenceId: run.errorRef, action: "proposal.generation", proposalId: run.version.proposalId };
  const source = error instanceof ClaudeError && error.cause ? error.cause : error;
  logger.error({ ...context, error: describeError(source) }, "Generation failed");
  let message = error instanceof ClaudeError ? error.message : "Something went wrong. Please try again.";
  if (shutdown.signal.aborted) message = INTERRUPTED;
  try {
    await db.transaction((tx) => finishRun(tx, run, { status: "failed", error: message, errorRef: run.errorRef }));
  } catch (saveError) {
    // The run stays open and is treated as interrupted once it is stale.
    logger.error({ ...context, error: describeError(saveError) }, "Generation failure could not be saved");
  }
}

async function logCall(run: Run, kind: "draft" | "relevance_check", call: CallResult) {
  if (call.problem) {
    logger.warn({ referenceId: run.errorRef, kind, problem: call.problem }, "Claude call was not usable");
  }
  await db.insert(generationLogs).values({
    runId: run.id,
    proposalId: run.version.proposalId,
    versionId: run.version.id,
    userId: run.userId,
    kind,
    model: claude.model,
    ...call.usage,
    stopReason: call.stopReason,
    status: call.problem ? "failure" : "success",
    durationMs: call.durationMs,
    errorRef: call.problem ? run.errorRef : null,
  });
}
