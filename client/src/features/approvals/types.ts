export type PendingApproval = {
  proposalId: string;
  companyName: string | null;
  clientName: string | null;
  versionNumber: number;
  ownerName: string;
  submittedAt: string;
};

export type ApprovalQueue = { approvals: PendingApproval[]; hasMore: boolean };
