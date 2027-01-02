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

export type Overview = {
  counts: Counts;
  actions: { items: ActionItem[]; hasMore: boolean };
};

/** The last 7 days, 30 days or 12 months. */
export type Period = "week" | "month" | "year";

/** One day, or one month in a year. Start is its first day, such as 2026-12-01. */
export type Bar = { start: string; created: number; accepted: number };

export type Performance = { period: Period; bars: Bar[] };
