"use client";

import { useQuery } from "@tanstack/react-query";
import { ClipboardCheck } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useMediaQuery } from "@/hooks/use-media-query";
import { handleApiError } from "@/lib/handle-api-error";
import { approvalQueries } from "../api/queries/approvals";
import { ApprovalCards } from "./approval-cards";
import { ApprovalTable } from "./approval-table";

/** Proposals this approver can decide. Those they were asked about come first, then the longest wait. */
export function ApprovalList() {
  const { data, error, isFetching, refetch } = useQuery(approvalQueries.pending());
  const isWide = useMediaQuery("(min-width: 48rem)");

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

  if (!data) {
    return (
      <div role="status" className="grid gap-4 rounded-card border border-line bg-surface p-4">
        <span className="sr-only">Loading approvals…</span>
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} className="h-[52px]" />
        ))}
      </div>
    );
  }

  const { approvals, hasMore } = data;
  if (approvals.length === 0) {
    return (
      <EmptyState icon={ClipboardCheck} title="Nothing to approve">
        Proposals appear here when a colleague submits them, whoever they asked. Your own go to another approver.
      </EmptyState>
    );
  }

  return (
    <>
      <section aria-label="Waiting for approval" className="overflow-hidden rounded-card border border-line bg-surface">
        {isWide ? <ApprovalTable approvals={approvals} /> : <ApprovalCards approvals={approvals} />}
      </section>
      {hasMore && <p className="text-ink-muted">These come first. More appear as you work through them.</p>}
    </>
  );
}
