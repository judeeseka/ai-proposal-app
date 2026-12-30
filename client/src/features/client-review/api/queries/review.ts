import { queryOptions } from "@tanstack/react-query";
import { viewProposal } from "../client";

export const reviewQuery = (token: string | null) =>
  queryOptions({
    queryKey: ["client-review", token],
    queryFn: () => viewProposal(token ?? ""),
    enabled: token !== null,
    // The key holds a secret, so drop it as soon as the page is left.
    gcTime: 0,
  });
