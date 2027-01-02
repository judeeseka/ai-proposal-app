import { and, desc, eq, lt, or, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { clientLinks, emailDeliveries, proposals, proposalVersions } from "../db/schema.js";
import type { SessionUser } from "./auth-service.js";
import { sendCutoff } from "./send-queries.js";

/** Matches canView: approvers see every proposal, salespeople see their own. */
export const visibleTo = (user: SessionUser) =>
  user.role === "approver" ? undefined : eq(proposals.ownerId, user.id);

/** The newest version of every proposal. */
export const latestVersions = () =>
  db
    .selectDistinctOn([proposalVersions.proposalId], {
      proposalId: proposalVersions.proposalId,
      versionId: proposalVersions.id,
      status: proposalVersions.status,
      companyName: proposalVersions.companyName,
      clientName: proposalVersions.clientName,
      estimatedPricing: proposalVersions.estimatedPricing,
    })
    .from(proposalVersions)
    .orderBy(proposalVersions.proposalId, desc(proposalVersions.versionNumber))
    .as("latest");

/** The last attempt to email each version to its client. */
export const lastSends = () =>
  db
    .selectDistinctOn([clientLinks.versionId], {
      versionId: clientLinks.versionId,
      status: emailDeliveries.status,
      createdAt: emailDeliveries.createdAt,
    })
    .from(emailDeliveries)
    .innerJoin(clientLinks, eq(clientLinks.id, emailDeliveries.clientLinkId))
    .where(eq(emailDeliveries.kind, "proposal"))
    .orderBy(clientLinks.versionId, desc(emailDeliveries.createdAt))
    .as("last_send");

/** Approved but not sent, because the last attempt failed or was interrupted. */
export const isSendFailed = (latest: ReturnType<typeof latestVersions>, lastSend: ReturnType<typeof lastSends>) =>
  sql<boolean>`(${latest.status} = 'approved' and coalesce(${or(
    eq(lastSend.status, "failed"),
    and(eq(lastSend.status, "pending"), lt(lastSend.createdAt, sendCutoff())),
  )}, false))`;
