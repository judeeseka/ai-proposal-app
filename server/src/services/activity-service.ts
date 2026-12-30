import type { Db } from "../db/index.js";
import { activityLogs } from "../db/schema.js";

export type Actor = { type: "user"; id: string } | { type: "client" } | { type: "system" };

type Entry = {
  actor: Actor;
  action: string;
  outcome?: "success" | "failure";
  targetUserId?: string;
  proposalId?: string;
  versionId?: string;
  errorRef?: string;
  details?: Record<string, unknown>;
};

/** Pass the transaction that makes the change, so neither is saved without the other. */
export async function logActivity(tx: Db, { actor, ...entry }: Entry) {
  await tx.insert(activityLogs).values({
    ...entry,
    actorType: actor.type,
    actorId: actor.type === "user" ? actor.id : null,
  });
}
