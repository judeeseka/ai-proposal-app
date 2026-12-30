import { queryOptions } from "@tanstack/react-query";
import { checkPasswordLink } from "../client";

export const passwordLinkQuery = (token: string | null) =>
  queryOptions({
    queryKey: ["auth", "password-link", token],
    queryFn: () => checkPasswordLink(token ?? ""),
    enabled: token !== null,
    staleTime: Infinity,
    // The key holds a secret, so drop it as soon as the page is left.
    gcTime: 0,
  });
