import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { proposalQueries } from "@/features/proposals";
import type { Period } from "../../types";
import { getOverview, getPerformance } from "../client";

export const overviewQueries = {
  /** Under the proposals key, so every change to a proposal refreshes it. */
  all: () => [...proposalQueries.all(), "overview"] as const,
  detail: () => queryOptions({ queryKey: [...overviewQueries.all(), "detail"], queryFn: getOverview }),
  performance: (period: Period) =>
    queryOptions({
      queryKey: [...overviewQueries.all(), "performance", period],
      queryFn: () => getPerformance(period),
      // Changing the period keeps the old chart until the new one is ready.
      placeholderData: keepPreviousData,
    }),
};
