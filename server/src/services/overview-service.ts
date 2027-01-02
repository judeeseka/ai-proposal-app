import { and, asc, desc, eq, gte, isNotNull, isNull, lte, type SQLWrapper, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { clientLinks, emailDeliveries, proposals, proposalVersions } from "../db/schema.js";
import type { GetPerformanceRequest } from "../utils/validators.js";
import type { SessionUser } from "./auth-service.js";
import { isSendFailed, lastSends, latestVersions, visibleTo } from "./proposal-list-queries.js";
import { sendCutoff } from "./send-queries.js";

const MAX_ACTIONS = 10;

type ActionReason = "returned" | "send_failed" | "not_sent" | "link_expired";

/** What the Overview page shows, apart from performance, which has its own period (FR-24a). */
export async function getOverview(user: SessionUser) {
  const [counts, actions] = await Promise.all([countProposals(user), listActions(user)]);
  return { counts, actions };
}

async function countProposals(user: SessionUser) {
  const latest = latestVersions();
  const [counts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      pendingApproval: sql<number>`(count(*) filter (where ${latest.status} = 'pending_approval'))::int`,
      sent: sql<number>`(count(*) filter (where ${latest.status} = 'sent'))::int`,
      accepted: sql<number>`(count(*) filter (where ${latest.status} = 'accepted'))::int`,
    })
    .from(proposals)
    .innerJoin(latest, eq(latest.proposalId, proposals.id))
    .where(visibleTo(user));
  return counts!;
}

/** Proposals that wait for their owner, longest wait first. Approvers get only their own too, as nobody else can act. */
async function listActions(user: SessionUser) {
  const latest = latestVersions();
  const lastSend = lastSends();
  // The newest link that reached the client, as on the proposal page.
  const lastLink = db
    .selectDistinctOn([clientLinks.versionId], {
      versionId: clientLinks.versionId,
      expiresAt: clientLinks.expiresAt,
      revokedAt: clientLinks.revokedAt,
    })
    .from(clientLinks)
    .innerJoin(emailDeliveries, eq(emailDeliveries.clientLinkId, clientLinks.id))
    .where(and(eq(emailDeliveries.kind, "proposal"), eq(emailDeliveries.status, "sent")))
    .orderBy(clientLinks.versionId, desc(clientLinks.createdAt))
    .as("last_link");

  const isSending = and(eq(lastSend.status, "pending"), gte(lastSend.createdAt, sendCutoff()));
  // A link that was ended on purpose is not a reminder.
  const isExpired = and(
    eq(latest.status, "sent"),
    isNull(lastLink.revokedAt),
    lte(lastLink.expiresAt, new Date()),
  );
  const reason = sql<ActionReason | null>`case
    when ${latest.status} = 'changes_requested' then 'returned'
    when ${isSending} then null
    when ${isSendFailed(latest, lastSend)} then 'send_failed'
    when ${latest.status} = 'approved' then 'not_sent'
    when ${isExpired} then 'link_expired'
  end`;

  const rows = await db
    .select({
      id: proposals.id,
      companyName: latest.companyName,
      clientName: latest.clientName,
      reason: sql<ActionReason>`${reason}`,
      updatedAt: proposals.updatedAt,
    })
    .from(proposals)
    .innerJoin(latest, eq(latest.proposalId, proposals.id))
    .leftJoin(lastSend, eq(lastSend.versionId, latest.versionId))
    .leftJoin(lastLink, eq(lastLink.versionId, latest.versionId))
    .where(and(eq(proposals.ownerId, user.id), isNotNull(reason)))
    .orderBy(asc(proposals.updatedAt), asc(proposals.id))
    .limit(MAX_ACTIONS + 1);
  return { items: rows.slice(0, MAX_ACTIONS), hasMore: rows.length > MAX_ACTIONS };
}

type Period = GetPerformanceRequest["query"]["period"];

/** How each period is divided. */
const periods = {
  week: { unit: "day", count: 7 },
  month: { unit: "day", count: 30 },
  year: { unit: "month", count: 12 },
} as const;

/** When each day or month of the period starts in UTC, oldest first. The last is today or this month. */
export function periodStarts(period: Period, now = new Date()) {
  const { unit, count } = periods[period];
  const [year, month, day] = [now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()];
  return Array.from({ length: count }, (_, index) => {
    const back = count - 1 - index;
    return new Date(unit === "day" ? Date.UTC(year, month, day - back) : Date.UTC(year, month - back, 1));
  });
}

/** Proposals created, and accepted by the client, in each part of the period. */
export async function measurePerformance(user: SessionUser, period: Period) {
  const starts = periodStarts(period);
  const start = starts[0]!;
  const visible = visibleTo(user);
  // Written into the query, because Postgres can't match a parameter in "group by" to one in "select".
  const unit = sql.raw(`'${periods[period].unit}'`);
  const startOf = (time: SQLWrapper) =>
    sql<string>`to_char(date_trunc(${unit}, ${time} at time zone 'UTC'), 'YYYY-MM-DD')`;

  const createdIn = startOf(proposals.createdAt);
  const acceptedIn = startOf(clientLinks.decidedAt);

  const [created, accepted] = await Promise.all([
    db
      .select({ start: createdIn, count: sql<number>`count(*)::int` })
      .from(proposals)
      .where(and(visible, gte(proposals.createdAt, start)))
      .groupBy(createdIn),
    db
      .select({ start: acceptedIn, count: sql<number>`count(*)::int` })
      .from(clientLinks)
      .innerJoin(proposalVersions, eq(proposalVersions.id, clientLinks.versionId))
      .innerJoin(proposals, eq(proposals.id, proposalVersions.proposalId))
      .where(and(visible, eq(clientLinks.decision, "accepted"), gte(clientLinks.decidedAt, start)))
      .groupBy(acceptedIn),
  ]);

  return {
    period,
    bars: starts.map((time) => {
      const day = time.toISOString().slice(0, 10);
      const countIn = (rows: { start: string; count: number }[]) => rows.find((row) => row.start === day)?.count ?? 0;
      return { start: day, created: countIn(created), accepted: countIn(accepted) };
    }),
  };
}
