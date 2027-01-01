export type PendingApproval = {
  proposalId: string;
  companyName: string | null;
  clientName: string | null;
  versionNumber: number;
  ownerName: string;
  submittedAt: string;
  /** Null when nobody in particular was asked. Missing when the server is older than this page. */
  askedName?: string | null;
  askedYou?: boolean;
};

export type ApprovalQueue = { approvals: PendingApproval[]; hasMore: boolean };
