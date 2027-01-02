import { and, asc, desc, eq, gte, isNotNull, isNull, lte, type SQLWrapper, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { approvals, clientLinks, emailDeliveries, proposals, proposalVersions } from "../db/schema.js";
import type { SessionUser } from "./auth-service.js";
import { isSendFailed, lastSends, latestVersions, visibleTo } from "./proposal-list-queries.js";
import { sendCutoff } from "./send-queries.js";

const MAX_ACTIONS = 10;
const WEEKS = 12;
const DAY_MS = 24 * 60 * 60 * 1000;

type ActionReason = "returned" | "send_failed" | "not_sent" | "link_expired";

/** What the Overview page shows (FR-24a). */
export async function getOverview(user: SessionUser) {
  const [counts, actions, performance] = await Promise.all([
    countProposals(user),
    listActions(user),
    measurePerformance(user),
  ]);
  return { counts, actions, performance };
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

/** The Mondays that start each of the last 12 weeks in UTC, oldest first. The last is this week's. */
export function recentWeeks(now = new Date()) {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const monday = today - ((now.getUTCDay() + 6) % 7) * DAY_MS;
  return Array.from({ length: WEEKS }, (_, index) => new Date(monday - (WEEKS - 1 - index) * 7 * DAY_MS));
}

async function measurePerformance(user: SessionUser) {
  const weeks = recentWeeks();
  const start = weeks[0]!;
  const visible = visibleTo(user);

  const firstSubmission = db
    .select({
      proposalId: proposalVersions.proposalId,
      submittedAt: sql<Date>`min(${approvals.submittedAt})`.mapWith(approvals.submittedAt).as("first_submitted_at"),
    })
    .from(approvals)
    .innerJoin(proposalVersions, eq(proposalVersions.id, approvals.versionId))
    .groupBy(proposalVersions.proposalId)
    .as("first_submission");

  const createdWeek = sql<string>`to_char(date_trunc('week', ${proposals.createdAt} at time zone 'UTC'), 'YYYY-MM-DD')`;
  const answeredWeek = sql<string>`to_char(date_trunc('week', ${clientLinks.decidedAt} at time zone 'UTC'), 'YYYY-MM-DD')`;

  const [created, answers, [submit], [approval]] = await Promise.all([
    db
      .select({ week: createdWeek, count: sql<number>`count(*)::int` })
      .from(proposals)
      .where(and(visible, gte(proposals.createdAt, start)))
      .groupBy(createdWeek),
    db
      .select({ week: answeredWeek, decision: clientLinks.decision, count: sql<number>`count(*)::int` })
      .from(clientLinks)
      .innerJoin(proposalVersions, eq(proposalVersions.id, clientLinks.versionId))
      .innerJoin(proposals, eq(proposals.id, proposalVersions.proposalId))
      .where(and(visible, isNotNull(clientLinks.decision), gte(clientLinks.decidedAt, start)))
      .groupBy(answeredWeek, clientLinks.decision),
    db
      .select({ seconds: medianSeconds(proposals.createdAt, firstSubmission.submittedAt) })
      .from(firstSubmission)
      .innerJoin(proposals, eq(proposals.id, firstSubmission.proposalId))
      .where(and(visible, gte(firstSubmission.submittedAt, start))),
    db
      .select({ seconds: medianSeconds(approvals.submittedAt, approvals.decidedAt) })
      .from(approvals)
      .innerJoin(proposalVersions, eq(proposalVersions.id, approvals.versionId))
      .innerJoin(proposals, eq(proposals.id, proposalVersions.proposalId))
      .where(and(visible, gte(approvals.decidedAt, start))),
  ]);

  const accepted = answers.filter(({ decision }) => decision === "accepted");
  const sum = (rows: { count: number }[]) => rows.reduce((total, { count }) => total + count, 0);
  return {
    accepted: sum(accepted),
    answered: sum(answers),
    /** Null when nothing was measured. */
    submitSeconds: submit!.seconds,
    approvalSeconds: approval!.seconds,
    weeks: weeks.map((monday) => {
      const week = monday.toISOString().slice(0, 10);
      const countIn = (rows: { week: string; count: number }[]) => rows.find((row) => row.week === week)?.count ?? 0;
      return { week, created: countIn(created), accepted: countIn(accepted) };
    }),
  };
}

const medianSeconds = (from: SQLWrapper, to: SQLWrapper) =>
  sql<number | null>`percentile_cont(0.5) within group (order by extract(epoch from ${to} - ${from}))`;
