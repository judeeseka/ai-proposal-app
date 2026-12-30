import { queryOptions } from "@tanstack/react-query";
import { listApprovals } from "../client";

export const approvalQueries = {
  all: () => ["approvals"] as const,
  pending: () => queryOptions({ queryKey: [...approvalQueries.all(), "pending"], queryFn: listApprovals }),
};
