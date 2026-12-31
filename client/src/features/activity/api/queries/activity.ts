import { queryOptions } from "@tanstack/react-query";
import type { ActivityFilter } from "../../types";
import { listActivity } from "../client";

export const activityQueries = {
  all: () => ["activity"] as const,
  list: (filter: ActivityFilter, cursor?: string) =>
    queryOptions({
      queryKey: [...activityQueries.all(), "list", filter, cursor],
      queryFn: () => listActivity(filter, cursor),
      // Nearly every action adds an entry, so opening the page always loads it again.
      staleTime: 0,
    }),
};
