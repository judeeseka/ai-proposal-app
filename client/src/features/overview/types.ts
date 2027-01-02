/** What an approved or returned proposal waits for its owner to do. */
export type ActionReason = "returned" | "send_failed" | "not_sent" | "link_expired";

export type ActionItem = {
  id: string;
  companyName: string | null;
  clientName: string | null;
  reason: ActionReason;
  updatedAt: string;
};

export type Counts = { total: number; pendingApproval: number; sent: number; accepted: number };

/** Week is its Monday, such as 2026-12-28. */
export type Week = { week: string; created: number; accepted: number };

/** The last 12 weeks. Times are medians, and null when nothing was measured. */
export type Performance = {
  accepted: number;
  answered: number;
  submitSeconds: number | null;
  approvalSeconds: number | null;
  weeks: Week[];
};

export type Overview = {
  counts: Counts;
  actions: { items: ActionItem[]; hasMore: boolean };
  performance: Performance;
};
