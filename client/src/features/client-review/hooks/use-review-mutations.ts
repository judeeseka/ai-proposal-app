import { useMutation, useQueryClient } from "@tanstack/react-query";
import { downloadPdf } from "@/lib/download-pdf";
import { toastError } from "@/lib/toast-error";
import { getPdf, sendResponse } from "../api/client";
import { reviewQuery } from "../api/queries/review";
import type { ClientDecision } from "../types";
import type { ResponseForm } from "../utils";

export function useRespond(token: string) {
  const queryClient = useQueryClient();
  const { queryKey } = reviewQuery(token);
  return useMutation({
    mutationFn: ({ decision, comment }: ResponseForm & { decision: ClientDecision }) =>
      sendResponse({ token, decision, comment }),
    onSuccess: (response) => queryClient.setQueryData(queryKey, (review) => review && { ...review, response }),
    // They may have answered in another tab, so show what was saved.
    onError: () => queryClient.invalidateQueries({ queryKey }),
  });
}

export function useDownloadPdf(token: string, companyName: string) {
  return useMutation({ mutationFn: () => downloadPdf(getPdf(token), companyName), onError: toastError });
}
