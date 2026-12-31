import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { claude, ClaudeError } from "../config/claude.js";
import { type Db, db } from "../db/index.js";
import {
  type Conflict,
  generationLogs,
  generationRuns,
  type proposalVersions,
  type SectionKind,
  supportingFiles,
} from "../db/schema.js";
import { describeError } from "../utils/errors/app-error.js";
import { UnprocessableEntityError } from "../utils/errors/http-error.js";
import { logger } from "../utils/logger.js";
import { logActivity } from "./activity-service.js";
import type { SessionUser } from "./auth-service.js";
import { askClaude, type CallResult } from "./claude-service.js";
import { materialRef, relevancePrompt, relevanceSchema } from "./generation-prompts.js";
import { INTERRUPTED } from "./generation-run-service.js";
import { loadMaterials, needsDecision } from "./material-queries.js";
import { lockDraft } from "./proposal-service.js";

/** Covers a whole run, including the relevance check and any retry. */
const RUN_TIMEOUT_MS = 90_000;

type Version = typeof proposalVersions.$inferSelect;
export type Material = typeof supportingFiles.$inferSelect;
/** Edits are refused during a run, so the intake and material it starts with stay current. */
export type Run = {
  id: string;
  errorRef: string;
  userId: string;
  version: Version;
  materials: Material[];
  /** Null when the run writes the whole draft. */
  section: SectionKind | null;
};

/** Asks Claude for the text, then saves it and calls finishRun in one transaction. */
type Write = (run: Run, materials: Material[], signal: AbortSignal) => Promise<void>;

type Task = {
  section?: SectionKind | null;
  instruction?: string | null;
  /** Runs with the version locked. Throws if the run can't start. */
  prepare: (tx: Db, version: Version) => Promise<Write>;
};

const required = {
  clientName: "client name",
  companyName: "company name",
  dateOfCall: "date of call",
  salespersonName: "salesperson name",
  clientNeedsSummary: "client needs",
} as const;

const active = new Set<Promise<void>>();
const shutdown = new AbortController();

/** Resolves when no run is active. */
export const generationsSettled = async () => void (await Promise.all(active));

/** Call before closing the database. */
export function stopGenerations() {
  shutdown.abort();
  return generationsSettled();
}

const describeTarget = (section: SectionKind | null) => (section ? { section } : {});

/** Opens a run and answers at once. Claude's part continues in the background. */
export async function startRun(user: SessionUser, proposalId: string, { section = null, instruction, prepare }: Task) {
  const { run, write } = await db.transaction(async (tx) => {
    const version = await lockDraft(tx, user, proposalId);
    const missing = Object.entries(required).flatMap(([key, label]) =>
      version[key as keyof typeof required] ? [] : [label],
    );
    if (missing.length > 0) {
      throw new UnprocessableEntityError(`Fill in the ${missing.join(", ")} first.`, "intake_incomplete");
    }
    const write = await prepare(tx, version);
    const materials = await loadMaterials(tx, proposalId);
    const [row] = await tx
      .insert(generationRuns)
      .values({ proposalId, versionId: version.id, userId: user.id, section, instruction, startedAt: new Date() })
      .returning({ id: generationRuns.id });
    await logActivity(tx, {
      actor: { type: "user", id: user.id },
      action: "proposal.generation_started",
      proposalId,
      versionId: version.id,
      details: describeTarget(section),
    });
    return {
      run: { id: row!.id, errorRef: randomUUID(), userId: user.id, version, materials, section } satisfies Run,
      write,
    };
  });

  const work = perform(run, write);
  active.add(work);
  void work.finally(() => active.delete(work));
  return { runId: run.id };
}

/** Never rejects: a failure is recorded on the run. */
async function perform(run: Run, write: Write) {
  try {
    const signal = AbortSignal.any([AbortSignal.timeout(RUN_TIMEOUT_MS), shutdown.signal]);
    const materials = await labelMaterials(run, signal);
    if (materials.some(needsDecision)) {
      await db.transaction((tx) => finishRun(tx, run, { status: "needs_review" }));
      return;
    }
    await write(run, materials, signal);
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

type Outcome =
  | { status: "succeeded"; conflicts?: Conflict[]; inputHash: string }
  | { status: "needs_review" }
  | { status: "failed"; error: string; errorRef: string };

/** Throws if the run was already closed, so a late result can't overwrite newer work. */
export async function finishRun(tx: Db, run: Run, outcome: Outcome) {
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
    details: { result: outcome.status, ...describeTarget(run.section) },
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

export async function logCall(run: Run, kind: "draft" | "regeneration" | "relevance_check", call: CallResult) {
  if (call.problem) {
    logger.warn({ referenceId: run.errorRef, kind, problem: call.problem }, "Claude call was not usable");
  }
  await db.insert(generationLogs).values({
    runId: run.id,
    proposalId: run.version.proposalId,
    versionId: run.version.id,
    userId: run.userId,
    kind,
    section: kind === "regeneration" ? run.section : null,
    model: claude.model,
    ...call.usage,
    stopReason: call.stopReason,
    status: call.problem ? "failure" : "success",
    durationMs: call.durationMs,
    errorRef: call.problem ? run.errorRef : null,
  });
}
