"use client";

import { useQuery } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMediaQuery } from "@/hooks/use-media-query";
import { handleApiError } from "@/lib/handle-api-error";
import { proposalQueries } from "../api/queries/proposals";
import type { ProposalStatus } from "../types";
import { ProposalCards } from "./proposal-cards";
import { statuses } from "./proposal-status";
import { ProposalTable } from "./proposal-table";
import { StatusFilter, toStatus } from "./status-filter";

export function ProposalList() {
  const status = toStatus(useSearchParams().get("status"));
  return (
    <>
      <StatusFilter status={status} />
      <ProposalPageView status={status} />
    </>
  );
}

function ProposalPageView({ status }: { status?: ProposalStatus }) {
  const cursor = useSearchParams().get("cursor") ?? undefined;
  const { data, error, isFetching, refetch } = useQuery(proposalQueries.list(cursor, status));
  const isWide = useMediaQuery("(min-width: 48rem)");

  if (!data && error) {
    const { message, referenceId } = handleApiError(error);
    return (
      <ErrorState
        title="Proposals didn't load"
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
        <span className="sr-only">Loading proposals…</span>
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} className="h-[52px]" />
        ))}
      </div>
    );
  }

  const { proposals, nextCursor } = data;
  return (
    <>
      {proposals.length === 0 ? (
        <EmptyState icon={FileText} title={cursor ? "No more proposals" : status ? "Nothing with this status" : "No proposals yet"}>
          {cursor
            ? "Go back to the newest ones."
            : status
              ? `No proposal is marked “${statuses[status].label}”.`
              : "Create one from your notes after a discovery call."}
        </EmptyState>
      ) : (
        <section aria-label="Proposals" className="overflow-hidden rounded-card border border-line bg-surface">
          {isWide ? <ProposalTable proposals={proposals} /> : <ProposalCards proposals={proposals} />}
        </section>
      )}
      {(cursor || nextCursor) && (
        <nav aria-label="Pages" className="flex justify-between gap-2">
          {cursor && (
            <Button asChild variant="secondary">
              <Link href={{ pathname: "/dashboard/proposals", query: status && { status } }}>Newest</Link>
            </Button>
          )}
          {nextCursor && (
            <Button asChild variant="secondary" className="ml-auto">
              <Link href={{ query: { ...(status && { status }), cursor: nextCursor } }}>Older</Link>
            </Button>
          )}
        </nav>
      )}
    </>
  );
}
