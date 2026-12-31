export type ActivityFilter = "all" | "proposals" | "accounts" | "failures";

export type ActivityEntry = {
  id: string;
  actorType: "user" | "client" | "system";
  actorName: string | null;
  action: string;
  outcome: "success" | "failure";
  /** The person it was done to, or who was emailed. */
  targetName: string | null;
  proposalId: string | null;
  companyName: string | null;
  versionNumber: number | null;
  errorRef: string | null;
  section: "introduction" | "project_scope" | "recommended_approach" | "deliverables" | null;
  result: "succeeded" | "needs_review" | "failed" | null;
  createdAt: string;
};

export type ActivityPage = { entries: ActivityEntry[]; nextCursor: string | null };
