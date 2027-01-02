"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Card } from "@/components/common/card";
import { ErrorState } from "@/components/common/error-state";
import { ProposalLink } from "@/components/common/proposal-link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { approvalQueries } from "@/features/approvals";
import { formatAgo } from "@/lib/format-date";
import { handleApiError } from "@/lib/handle-api-error";

const SHOWN = 5;

/** The top of the approvals queue. Show it to approvers only: the server refuses anyone else. */
export function DecisionList() {
  const { data, error, isFetching, refetch } = useQuery(approvalQueries.pending());

  if (!data && error) {
    const { message, referenceId } = handleApiError(error);
    return (
      <ErrorState
        title="Approvals didn't load"
        message={message}
        referenceId={referenceId}
        onRetry={() => refetch()}
        busy={isFetching}
      />
    );
  }

  return (
    <Card title="Waiting for your decision" description="The ones you were asked about come first.">
      {!data ? (
        <div role="status" className="grid gap-3">
          <span className="sr-only">Loading approvals…</span>
          <Skeleton className="h-[52px]" />
          <Skeleton className="h-[52px]" />
        </div>
      ) : data.approvals.length === 0 ? (
        <p className="text-ink-muted">Nothing to approve.</p>
      ) : (
        <ul className="divide-y divide-line">
          {data.approvals.slice(0, SHOWN).map((approval) => (
            <li
              key={approval.proposalId}
              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div className="grid min-w-0 gap-2">
                <ProposalLink proposal={{ ...approval, id: approval.proposalId }} />
                <p className="text-xs wrap-anywhere text-ink-muted">
                  From {approval.ownerName}, {formatAgo(approval.submittedAt)}
                </p>
              </div>
              <Button asChild variant="secondary">
                <Link
                  href={`/dashboard/proposals/${approval.proposalId}`}
                  aria-label={`Review: ${approval.companyName ?? "Untitled proposal"}`}
                >
                  Review
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
      {data && data.approvals.length > SHOWN && (
        <Button asChild variant="secondary" className="justify-self-start">
          <Link href="/dashboard/approvals">View all</Link>
        </Button>
      )}
    </Card>
  );
}
