import { queryOptions } from "@tanstack/react-query";
import type { ProposalStatus } from "../../types";
import { getProposal, listProposals } from "../client";

const POLL_MS = 2000;

export const proposalQueries = {
  all: () => ["proposals"] as const,
  list: (cursor?: string, status?: ProposalStatus) =>
    queryOptions({
      queryKey: [...proposalQueries.all(), "list", cursor, status],
      queryFn: () => listProposals(cursor, status),
    }),
  detail: (id: string, version?: string) =>
    queryOptions({
      queryKey: [...proposalQueries.all(), "detail", id, version],
      queryFn: () => getProposal(id, version),
      // Generating and sending finish on the server, so follow them until they end.
      refetchInterval: ({ state: { data } }) =>
        data?.run?.status === "running" || data?.delivery?.lastSend?.status === "pending" || data?.emailsSending
          ? POLL_MS
          : false,
    }),
};
