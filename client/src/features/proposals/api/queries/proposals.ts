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
      // Generation runs on the server, so follow it until it ends.
      refetchInterval: ({ state }) => (state.data?.run?.status === "running" ? POLL_MS : false),
    }),
};
