export type ProposalStatus =
  | "draft"
  | "pending_approval"
  | "changes_requested"
  | "approved"
  | "sent"
  | "accepted"
  | "declined";

export type Intake = {
  clientName: string | null;
  clientEmail: string | null;
  companyName: string | null;
  dateOfCall: string | null;
  salespersonName: string | null;
  clientNeedsSummary: string | null;
  projectScope: string | null;
  goalsAndObjectives: string | null;
  recommendedServices: string | null;
  proposedTimeline: string | null;
  estimatedPricing: string | null;
};

/** What a call note says. Null where it says nothing. */
export type NoteIntake = Omit<Intake, "salespersonName">;

export type ProposalSummary = Pick<Intake, "companyName" | "clientName" | "estimatedPricing"> & {
  id: string;
  status: ProposalStatus;
  /** Approved, but the last attempt to email it failed. */
  sendFailed: boolean;
  ownerName: string;
  updatedAt: string;
};

export type ProposalPage = { proposals: ProposalSummary[]; nextCursor: string | null };

export type Material = {
  id: string;
  source: "paste" | "upload";
  filename: string | null;
  preview: string;
  characters: number;
  relevance: "related" | "partly_related" | "unrelated" | null;
  relevanceReason: string | null;
  otherClients: string[] | null;
  /** Null until someone decides. */
  kept: boolean | null;
};

export type SectionKind = "introduction" | "project_scope" | "recommended_approach" | "deliverables";

/** Parts of the proposal that come straight from the intake. */
export type Term = "timeline" | "pricing";

/** Checked means the salesperson has settled it. */
type Warning = { code: string; message: string; checked?: boolean };

export type Section = {
  kind: SectionKind;
  content: string;
  warnings: Warning[];
  /** Regenerated text waiting for a choice. */
  candidateContent: string | null;
  candidateWarnings: Warning[];
  edited: boolean;
  outdated: boolean;
  /** Sent back with each change, so an old page can't overwrite newer text. */
  revision: number;
};

export type Run = {
  id: string;
  status: "running" | "needs_review" | "succeeded" | "failed";
  /** Null when the run writes the whole draft. */
  section: SectionKind | null;
  instruction: string | null;
  error: string | null;
  errorRef: string | null;
};

export type Conflict = {
  field: Exclude<keyof Intake, "salespersonName">;
  formValue: string;
  materialValue: string;
  source: string;
  checked?: boolean;
};

/** One submission and its answer, which is null while it waits. */
export type Approval = {
  id: string;
  submittedBy: string;
  submittedAt: string;
  /** Who was asked to decide. Null when nobody in particular was. */
  askedId?: string | null;
  askedName?: string | null;
  askedAt?: string | null;
  decision: Decision | null;
  decidedBy: string | null;
  decidedAt: string | null;
  comment: string | null;
};
export type Approver = { id: string; name: string };
export type Decision = "approved" | "changes_requested";

/** The name is the person it was meant for. */
export type FailedEmail = { id: string; name: string; error: string | null; errorRef: string | null };

/** How many people were emailed about a change. The change is saved either way. */
export type Notifications = {
  sent: number;
  /** Still being sent. Missing when the server is older than this page. */
  pending?: number;
  failed: number;
  errorRef: string | null;
};

/** Sending one version to the client, and what came of it. */
export type Delivery = {
  lastSend: { status: "pending" | "sent" | "failed"; error: string | null; errorRef: string | null } | null;
  /** The last link that reached the client. */
  link: { state: "live" | "expired" | "ended"; expiresAt: string; sentAt: string } | null;
  response: { decision: "accepted" | "declined"; comment: string | null; decidedAt: string } | null;
};
export type SendResult = { status: "pending" | "sent" | "failed"; error?: string | null; errorRef?: string | null };

export type VersionSummary = { versionNumber: number; status: ProposalStatus; createdAt: string };

export type Proposal = {
  id: string;
  ownerName: string;
  canEdit: boolean;
  /** The owner can copy this version into a new draft. */
  canRevise: boolean;
  canApprove: boolean;
  /** The owner can email it to the client, the first time or again. */
  canSend: boolean;
  delivery: Delivery | null;
  hasPdf: boolean;
  /** Fixed wording that ends every proposal. */
  nextSteps: string;
  /** What stops the owner from submitting it (FR-14). */
  blockers: string[];
  /** Who the owner can ask to approve it. Missing when the server is older than this page. */
  approvers?: Approver[];
  /** The person asked can no longer approve it. */
  askedUnavailable?: boolean;
  /** False when nobody else could approve it. */
  hasApprover: boolean;
  /** Newest first. */
  approvals: Approval[];
  /** Approval emails that this user can send again. Missing when the server is older than this page. */
  failedEmails?: FailedEmail[];
  /** An approval email is still being sent. */
  emailsSending?: boolean;
  isLatest: boolean;
  version: Intake & { status: ProposalStatus; versionNumber: number };
  /** Newest first. */
  versions: VersionSummary[];
  sections: Section[];
  materials: Material[];
  run: Run | null;
  conflicts: Conflict[];
};
