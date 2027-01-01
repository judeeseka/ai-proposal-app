import { db } from "../db/index.js";
import { generationLogs } from "../db/schema.js";
import { logger } from "../utils/logger.js";
import type { CallResult } from "./claude-service.js";

type Context = Pick<
  typeof generationLogs.$inferInsert,
  "runId" | "proposalId" | "versionId" | "userId" | "kind" | "section" | "model"
>;

/** Records one Claude call, usable or not (FR-26). */
export async function recordCall(context: Context, errorRef: string, call: CallResult) {
  if (call.problem) {
    logger.warn({ referenceId: errorRef, kind: context.kind, problem: call.problem }, "Claude call was not usable");
  }
  await db.insert(generationLogs).values({
    ...context,
    ...call.usage,
    stopReason: call.stopReason,
    status: call.problem ? "failure" : "success",
    durationMs: call.durationMs,
    errorRef: call.problem ? errorRef : null,
  });
}
