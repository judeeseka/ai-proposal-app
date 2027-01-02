import { queryOptions } from "@tanstack/react-query";
import { proposalQueries } from "@/features/proposals";
import { getOverview } from "../client";

export const overviewQueries = {
  /** Under the proposals key, so every change to a proposal refreshes it. */
  detail: () => queryOptions({ queryKey: [...proposalQueries.all(), "overview"], queryFn: getOverview }),
};
