import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db } from "../db/index.js";
import { activityLogs, proposals, proposalVersions, sectionKind, users } from "../db/schema.js";
import { ForbiddenError } from "../utils/errors/http-error.js";
import type { ListActivityRequest } from "../utils/validators.js";
import type { SessionUser } from "./auth-service.js";

const PAGE_SIZE = 20;

/** The only details that leave the server. Anything else in the log stays there. */
const shownDetails = z.object({
  section: z.enum(sectionKind.enumValues).optional().catch(undefined),
  result: z.enum(["succeeded", "needs_review", "failed"]).optional().catch(undefined),
});

const filters = {
  all: undefined,
  proposals: isNotNull(activityLogs.proposalId),
  accounts: isNull(activityLogs.proposalId),
  failures: eq(activityLogs.outcome, "failure"),
};

/** Newest first. Approvers see everything; salespeople see their own proposals only, as they do elsewhere. */
export async function listActivity(user: SessionUser, { cursor, filter }: ListActivityRequest["query"]) {
  const isApprover = user.role === "approver";
  if (filter === "accounts" && !isApprover) throw new ForbiddenError();

  const actor = alias(users, "actor");
  const target = alias(users, "target");
  const latest = db
    .selectDistinctOn([proposalVersions.proposalId], {
      proposalId: proposalVersions.proposalId,
      companyName: proposalVersions.companyName,
    })
    .from(proposalVersions)
    .orderBy(proposalVersions.proposalId, desc(proposalVersions.versionNumber))
    .as("latest");
  const rows = await db
    .select({
      id: activityLogs.id,
      actorType: activityLogs.actorType,
      actorName: actor.name,
      action: activityLogs.action,
      outcome: activityLogs.outcome,
      targetName: target.name,
      proposalId: activityLogs.proposalId,
      companyName: latest.companyName,
      versionNumber: proposalVersions.versionNumber,
      errorRef: activityLogs.errorRef,
      details: activityLogs.details,
      createdAt: activityLogs.createdAt,
    })
    .from(activityLogs)
    .leftJoin(actor, eq(actor.id, activityLogs.actorId))
    .leftJoin(target, eq(target.id, activityLogs.targetUserId))
    .leftJoin(proposals, eq(proposals.id, activityLogs.proposalId))
    .leftJoin(proposalVersions, eq(proposalVersions.id, activityLogs.versionId))
    .leftJoin(latest, eq(latest.proposalId, activityLogs.proposalId))
    .where(
      and(
        isApprover ? undefined : eq(proposals.ownerId, user.id),
        filters[filter],
        // Compared in the database, because it keeps microseconds that a JavaScript date loses.
        cursor
          ? sql`(${activityLogs.createdAt}, ${activityLogs.id}) < (select c.created_at, c.id from activity_logs c where c.id = ${cursor})`
          : undefined,
      ),
    )
    .orderBy(desc(activityLogs.createdAt), desc(activityLogs.id))
    .limit(PAGE_SIZE + 1);

  const page = rows.slice(0, PAGE_SIZE);
  return {
    entries: page.map(({ details, ...entry }) => {
      const { section, result } = shownDetails.parse(details ?? {});
      return { ...entry, section: section ?? null, result: result ?? null };
    }),
    nextCursor: rows.length > PAGE_SIZE ? page.at(-1)!.id : null,
  };
}
