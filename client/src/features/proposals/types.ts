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

export type ProposalSummary = Pick<Intake, "companyName" | "clientName" | "estimatedPricing"> & {
  id: string;
  status: ProposalStatus;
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

export type Section = { kind: SectionKind; content: string; warnings: { code: string; message: string }[] };

export type Run = {
  id: string;
  status: "running" | "needs_review" | "succeeded" | "failed";
  error: string | null;
  errorRef: string | null;
};

export type Conflict = { field: keyof Intake; formValue: string; materialValue: string; source: string };

export type Proposal = {
  id: string;
  ownerName: string;
  canEdit: boolean;
  version: Intake & { status: ProposalStatus; versionNumber: number };
  sections: Section[];
  materials: Material[];
  run: Run | null;
  conflicts: Conflict[];
  outdated: boolean;
};
