import { and, desc, eq, isNull } from "drizzle-orm";
import type { Db } from "../db/index.js";
import { generationRuns, type proposalVersions } from "../db/schema.js";
import { hashRequest } from "../utils/idempotency.js";
import { logActivity } from "./activity-service.js";

/** Runs stop themselves after 90 seconds. One still open after this long was cut off by a crash. */
const STALE_MS = 3 * 60 * 1000;
export const INTERRUPTED = "Generation was interrupted. Please try again.";

type Run = typeof generationRuns.$inferSelect;
const isStale = (run: Pick<Run, "status" | "startedAt">) =>
  run.status === "running" && Date.now() - run.startedAt.getTime() > STALE_MS;

/** Returns true if a run is really active. Lock the version first. */
export async function closeStaleRun(tx: Db, versionId: string) {
  const [run] = await tx
    .select()
    .from(generationRuns)
    .where(and(eq(generationRuns.versionId, versionId), eq(generationRuns.status, "running")));
  if (!run) return false;
  if (!isStale(run)) return true;
  await tx
    .update(generationRuns)
    .set({ status: "failed", error: INTERRUPTED, finishedAt: new Date() })
    .where(eq(generationRuns.id, run.id));
  await logActivity(tx, {
    actor: { type: "system" },
    action: "proposal.generation",
    outcome: "failure",
    proposalId: run.proposalId,
    versionId,
    details: { reason: "interrupted" },
  });
  return false;
}

/** The latest run, and the one that last wrote the whole draft. */
export async function latestRun(tx: Db, versionId: string) {
  const newest = (...conditions: Parameters<typeof and>) =>
    tx
      .select()
      .from(generationRuns)
      .where(and(eq(generationRuns.versionId, versionId), ...conditions))
      .orderBy(desc(generationRuns.startedAt))
      .limit(1);
  const [[run], [draftedFrom]] = await Promise.all([newest(), newest(eq(generationRuns.status, "succeeded"), isNull(generationRuns.section))]);
  if (!run) return { run: null, draftedFrom: null };
  const { id, status, section, instruction, error, errorRef, startedAt } = run;
  const shown = { id, status, section, instruction, error, errorRef, startedAt };
  return {
    run: isStale(run) ? { ...shown, status: "failed" as const, error: INTERRUPTED } : shown,
    draftedFrom: draftedFrom ?? null,
  };
}

type Version = typeof proposalVersions.$inferSelect;

/** Changes whenever something Claude was given changes. Text can't be edited, so material IDs are enough. */
export const hashInputs = (version: Version, materials: { id: string; kept: boolean | null }[]) =>
  hashRequest([
    ...[
      version.clientName,
      version.companyName,
      version.dateOfCall,
      version.salespersonName,
      version.clientNeedsSummary,
      version.projectScope,
      version.goalsAndObjectives,
      version.recommendedServices,
      version.proposedTimeline,
      version.estimatedPricing,
    ].map((value) => value ?? ""),
    ...materials
      .filter((item) => item.kept !== false)
      .map((item) => item.id)
      .sort(),
  ]);
