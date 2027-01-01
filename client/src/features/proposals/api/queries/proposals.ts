import { queryOptions } from "@tanstack/react-query";
import type { ProposalStatus } from "../../types";
import { getMaterialText, getProposal, listProposals } from "../client";

const POLL_MS = 2000;

/** Kept apart from the proposal, because this text never changes and can be long. */
export const materialQueries = {
  text: (proposalId: string, materialId: string) =>
    queryOptions({
      queryKey: ["material-text", proposalId, materialId],
      queryFn: () => getMaterialText(proposalId, materialId),
      staleTime: Infinity,
    }),
};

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
