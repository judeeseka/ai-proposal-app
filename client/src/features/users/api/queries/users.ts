import { queryOptions } from "@tanstack/react-query";
import { listUsers } from "../client";

export const userQueries = {
  all: () => ["users"] as const,
  list: () => queryOptions({ queryKey: [...userQueries.all(), "list"], queryFn: listUsers }),
};
