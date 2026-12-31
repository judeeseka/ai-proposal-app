"use client";

import { useQuery } from "@tanstack/react-query";
import { FormError } from "@/components/common/form-error";
import { WakingNotice } from "@/components/common/waking-notice";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLinkToken } from "@/hooks/use-link-token";
import { handleApiError } from "@/lib/handle-api-error";
import { reviewQuery } from "../api/queries/review";
import { ProposalDocument } from "./proposal-document";
import { ResponsePanel } from "./response-panel";

/** What a client sees after opening the link in their email. */
export function ClientReview() {
  const token = useLinkToken();
  const { data: review, error, isFetching, refetch } = useQuery(reviewQuery(token));

  if (!review && error) {
    // A refused link stays refused, so only a fault is worth trying again.
    const refused = (handleApiError(error).status ?? 500) < 500;
    return (
      <div className="grid gap-4 rounded-card border border-line bg-surface p-5 sm:p-8">
        <h1 className="text-[28px] leading-[34px] font-bold">
          {refused ? "We can't open this proposal" : "The proposal didn't load"}
        </h1>
        <FormError error={error} />
        {!refused && (
          <Button variant="secondary" className="justify-self-start" onClick={() => refetch()} disabled={isFetching}>
            Try again
          </Button>
        )}
      </div>
    );
  }

  if (!review || token === null) {
    return (
      <div className="grid gap-4">
        <span role="status" className="sr-only">
          Loading your proposal…
        </span>
        <WakingNotice />
        <Skeleton className="h-10 w-64 max-w-full" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <>
      <ProposalDocument document={review.document} token={token} />
      <ResponsePanel response={review.response} token={token} />
    </>
  );
}
