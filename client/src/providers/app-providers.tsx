"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { Toaster } from "@/components/ui/sonner";
import { handleApiError } from "@/lib/handle-api-error";

/** Retry once for network and server faults. A refusal would only be refused again. */
const shouldRetry = (count: number, error: Error) => {
  const { status } = handleApiError(error);
  return count < 1 && (status === undefined || status >= 500);
};

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 20_000, retry: shouldRetry, refetchOnWindowFocus: false } },
      }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster />
    </QueryClientProvider>
  );
}
