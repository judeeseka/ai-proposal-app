import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const time = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => time("created_at").notNull().defaultNow();
const updatedAt = () =>
  time("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const userRole = pgEnum("user_role", ["salesperson", "approver"]);
export const userStatus = pgEnum("user_status", ["invited", "active", "deactivated"]);
export const tokenPurpose = pgEnum("token_purpose", ["invite", "password_reset"]);
export const emailKind = pgEnum("email_kind", ["invite", "proposal", "approval_request", "approval_decision", "client_response"]);
export const deliveryStatus = pgEnum("delivery_status", ["pending", "sent", "failed"]);
export const actorType = pgEnum("actor_type", ["user", "client", "system"]);
export const outcome = pgEnum("outcome", ["success", "failure"]);
export const proposalStatus = pgEnum("proposal_status", [
  "draft",
  "pending_approval",
  "changes_requested",
  "approved",
  "sent",
  "accepted",
  "declined",
]);
export const sectionKind = pgEnum("section_kind", [
  "introduction",
  "project_scope",
  "recommended_approach",
  "deliverables",
]);
export const materialSource = pgEnum("material_source", ["paste", "upload"]);
export const relevance = pgEnum("relevance", ["related", "partly_related", "unrelated"]);
export const approvalDecision = pgEnum("approval_decision", ["approved", "changes_requested"]);
export const clientDecision = pgEnum("client_decision", ["accepted", "declined"]);
export const runStatus = pgEnum("run_status", ["running", "needs_review", "succeeded", "failed"]);
export const generationKind = pgEnum("generation_kind", ["draft", "regeneration", "relevance_check", "intake_note"]);

export type SectionKind = (typeof sectionKind.enumValues)[number];

/** Something in a generated section the salesperson should check (FR-10b). */
export type SectionWarning = {
  code: string;
  message: string;
  /** The salesperson has settled it, so nobody needs to see it again (FR-14). */
  checked?: boolean;
};

/** Material that disagrees with the intake form. The form wins (FR-9). */
export type Conflict = { field: string; formValue: string; materialValue: string; source: string; checked?: boolean };

/* Accounts */

export const users = pgTable(
  "users",
  {
    id: id(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash"),
    role: userRole("role").notNull(),
    status: userStatus("status").notNull().default("invited"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("users_email_unique").on(sql`lower(${t.email})`),
    check("users_active_has_password", sql`${t.status} <> 'active' or ${t.passwordHash} is not null`),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: time("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

export const userTokens = pgTable(
  "user_tokens",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id),
    purpose: tokenPurpose("purpose").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: time("expires_at").notNull(),
    usedAt: time("used_at"),
    revokedAt: time("revoked_at"),
    /** Null when the seed command issued it. */
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("user_tokens_one_open_per_user")
      .on(t.userId)
      .where(sql`${t.usedAt} is null and ${t.revokedAt} is null`),
  ],
);

/* Proposals */

export const proposals = pgTable(
  "proposals",
  {
    id: id(),
    /** Current owner. Can change when a proposal is reassigned. */
    ownerId: uuid("owner_id").notNull().references(() => users.id),
    /** Original author. Never changes. */
    createdBy: uuid("created_by").notNull().references(() => users.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("proposals_owner_id_idx").on(t.ownerId)],
);

/** Holds status and intake, so an approved version stays exactly as it was approved. */
export const proposalVersions = pgTable(
  "proposal_versions",
  {
    id: id(),
    proposalId: uuid("proposal_id").notNull().references(() => proposals.id),
    versionNumber: integer("version_number").notNull(),
    status: proposalStatus("status").notNull().default("draft"),
    createdBy: uuid("created_by").notNull().references(() => users.id),
    // Intake fields are nullable because an incomplete intake can be saved (FR-4).
    clientName: text("client_name"),
    clientEmail: text("client_email"),
    companyName: text("company_name"),
    dateOfCall: date("date_of_call"),
    salespersonName: text("salesperson_name"),
    clientNeedsSummary: text("client_needs_summary"),
    projectScope: text("project_scope"),
    goalsAndObjectives: text("goals_and_objectives"),
    recommendedServices: text("recommended_services"),
    proposedTimeline: text("proposed_timeline"),
    estimatedPricing: text("estimated_pricing"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("proposal_versions_number_unique").on(t.proposalId, t.versionNumber),
    index("proposal_versions_status_idx").on(t.status),
    check("proposal_versions_number_positive", sql`${t.versionNumber} > 0`),
  ],
);

/** Generated text only. Timeline and pricing are intake fields and never belong here (FR-7). */
export const sections = pgTable(
  "sections",
  {
    id: id(),
    versionId: uuid("version_id").notNull().references(() => proposalVersions.id),
    kind: sectionKind("kind").notNull(),
    content: text("content").notNull(),
    /** Regenerated text waiting for the salesperson to keep or discard (FR-13). */
    candidateContent: text("candidate_content"),
    candidateWarnings: jsonb("candidate_warnings").$type<SectionWarning[]>().notNull().default([]),
    candidateInputHash: text("candidate_input_hash"),
    warnings: jsonb("warnings").$type<SectionWarning[]>().notNull().default([]),
    /** The inputs this text was last written or checked against. Null when unknown, as on older drafts. */
    inputHash: text("input_hash"),
    /** Changed by hand since Claude wrote it. */
    edited: boolean("edited").notNull().default(false),
    /** Goes up with every change, so a page that is out of date can't overwrite newer text. */
    revision: integer("revision").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("sections_version_kind_unique").on(t.versionId, t.kind)],
);

export const supportingFiles = pgTable(
  "supporting_files",
  {
    id: id(),
    proposalId: uuid("proposal_id").notNull().references(() => proposals.id),
    source: materialSource("source").notNull(),
    filename: text("filename"),
    mimeType: text("mime_type"),
    sizeBytes: integer("size_bytes").notNull(),
    extractedText: text("extracted_text").notNull(),
    relevance: relevance("relevance"),
    relevanceReason: text("relevance_reason"),
    otherClients: text("other_clients").array(),
    /** Null until the salesperson decides. */
    kept: boolean("kept"),
    createdAt: createdAt(),
  },
  (t) => [
    index("supporting_files_proposal_id_idx").on(t.proposalId),
    check("supporting_files_size", sql`${t.sizeBytes} between 1 and 4194304`),
  ],
);

export const approvals = pgTable(
  "approvals",
  {
    id: id(),
    versionId: uuid("version_id").notNull().references(() => proposalVersions.id),
    submittedBy: uuid("submitted_by").notNull().references(() => users.id),
    submittedAt: time("submitted_at").notNull().defaultNow(),
    /** Who was asked to decide, and emailed. Any eligible approver can still decide. Null when nobody could be asked. */
    assignedTo: uuid("assigned_to").references(() => users.id),
    assignedAt: time("assigned_at"),
    decidedBy: uuid("decided_by").references(() => users.id),
    decision: approvalDecision("decision"),
    comment: text("comment"),
    decidedAt: time("decided_at"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("approvals_one_open_per_version").on(t.versionId).where(sql`${t.decision} is null`),
    index("approvals_version_id_idx").on(t.versionId),
    check("approvals_assignment_complete", sql`(${t.assignedTo} is null) = (${t.assignedAt} is null)`),
    check(
      "approvals_decision_complete",
      sql`(${t.decision} is null) = (${t.decidedBy} is null) and (${t.decision} is null) = (${t.decidedAt} is null)`,
    ),
    check(
      "approvals_changes_need_comment",
      sql`${t.decision} is distinct from 'changes_requested' or length(trim(coalesce(${t.comment}, ''))) > 0`,
    ),
  ],
);

export const clientLinks = pgTable(
  "client_links",
  {
    id: id(),
    versionId: uuid("version_id").notNull().references(() => proposalVersions.id),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: time("expires_at").notNull(),
    revokedAt: time("revoked_at"),
    decision: clientDecision("decision"),
    decisionReason: text("decision_reason"),
    decidedAt: time("decided_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("client_links_version_id_idx").on(t.versionId),
    uniqueIndex("client_links_one_decision_per_version")
      .on(t.versionId)
      .where(sql`${t.decision} is not null`),
    check("client_links_decision_complete", sql`(${t.decision} is null) = (${t.decidedAt} is null)`),
  ],
);

/* Delivery and logs */

export const emailDeliveries = pgTable(
  "email_deliveries",
  {
    id: id(),
    kind: emailKind("kind").notNull(),
    userTokenId: uuid("user_token_id").references(() => userTokens.id),
    clientLinkId: uuid("client_link_id").references(() => clientLinks.id),
    approvalId: uuid("approval_id").references(() => approvals.id),
    recipient: text("recipient").notNull(),
    /** Sent by the browser, one per attempt. Also passed to Ensend. */
    idempotencyKey: uuid("idempotency_key").notNull().unique(),
    /** Detects a key reused for a different request. Null on rows older than this rule. */
    requestHash: text("request_hash"),
    status: deliveryStatus("status").notNull().default("pending"),
    providerRef: text("provider_ref"),
    error: text("error"),
    errorRef: uuid("error_ref"),
    sentAt: time("sent_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("email_deliveries_user_token_id_idx").on(t.userTokenId),
    index("email_deliveries_client_link_id_idx").on(t.clientLinkId),
    uniqueIndex("email_deliveries_one_per_approval").on(t.approvalId, t.kind, t.recipient),
    // Compares text, because Postgres can't use an enum value in the transaction that adds it.
    check(
      "email_deliveries_link_matches_kind",
      sql`(${t.kind} = 'invite') = (${t.userTokenId} is not null)
        and (${t.kind}::text in ('proposal', 'client_response')) = (${t.clientLinkId} is not null)
        and num_nonnulls(${t.userTokenId}, ${t.clientLinkId}, ${t.approvalId}) = 1`,
    ),
  ],
);

/** A database trigger blocks updates and deletes; see the activity_logs_insert_only migration. */
export const activityLogs = pgTable(
  "activity_logs",
  {
    id: id(),
    actorType: actorType("actor_type").notNull(),
    actorId: uuid("actor_id").references(() => users.id),
    action: text("action").notNull(),
    outcome: outcome("outcome").notNull().default("success"),
    targetUserId: uuid("target_user_id").references(() => users.id),
    proposalId: uuid("proposal_id").references(() => proposals.id),
    versionId: uuid("version_id").references(() => proposalVersions.id),
    errorRef: uuid("error_ref"),
    details: jsonb("details").$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [
    index("activity_logs_proposal_id_idx").on(t.proposalId, t.createdAt),
    index("activity_logs_created_at_idx").on(t.createdAt, t.id),
    check("activity_logs_user_has_id", sql`(${t.actorType} = 'user') = (${t.actorId} is not null)`),
  ],
);

/** One press of Generate. It can hold several Claude calls, each with its own generation log. */
export const generationRuns = pgTable(
  "generation_runs",
  {
    id: id(),
    proposalId: uuid("proposal_id").notNull().references(() => proposals.id),
    versionId: uuid("version_id").notNull().references(() => proposalVersions.id),
    userId: uuid("user_id").notNull().references(() => users.id),
    /** Null when the run writes the whole draft. */
    section: sectionKind("section"),
    /** What the salesperson asked for, kept so a failed run can be tried again (FR-10). */
    instruction: text("instruction"),
    status: runStatus("status").notNull().default("running"),
    /** Safe to show the user. */
    error: text("error"),
    errorRef: uuid("error_ref"),
    conflicts: jsonb("conflicts").$type<Conflict[]>().notNull().default([]),
    /** The inputs the run used. */
    inputHash: text("input_hash"),
    startedAt: time("started_at").notNull().defaultNow(),
    finishedAt: time("finished_at"),
  },
  (t) => [
    index("generation_runs_version_id_idx").on(t.versionId, t.startedAt),
    uniqueIndex("generation_runs_one_running_per_version").on(t.versionId).where(sql`${t.status} = 'running'`),
    check("generation_runs_finished", sql`(${t.status} = 'running') = (${t.finishedAt} is null)`),
  ],
);

export const generationLogs = pgTable(
  "generation_logs",
  {
    id: id(),
    /** Null for a call note, which is read before there is a proposal. */
    proposalId: uuid("proposal_id").references(() => proposals.id),
    versionId: uuid("version_id").references(() => proposalVersions.id),
    runId: uuid("run_id").references(() => generationRuns.id),
    /** Null when the call covers every section or none. */
    section: sectionKind("section"),
    userId: uuid("user_id").notNull().references(() => users.id),
    kind: generationKind("kind").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    cacheReadTokens: integer("cache_read_tokens"),
    cacheCreationTokens: integer("cache_creation_tokens"),
    stopReason: text("stop_reason"),
    status: outcome("status").notNull(),
    durationMs: integer("duration_ms").notNull(),
    errorRef: uuid("error_ref"),
    createdAt: createdAt(),
  },
  (t) => [index("generation_logs_proposal_id_idx").on(t.proposalId, t.createdAt)],
);
