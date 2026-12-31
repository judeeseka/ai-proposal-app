"use client";

import { useQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMediaQuery } from "@/hooks/use-media-query";
import { handleApiError } from "@/lib/handle-api-error";
import { activityQueries } from "../api/queries/activity";
import type { ActivityFilter as Filter } from "../types";
import { toFilter } from "../utils";
import { ActivityCards } from "./activity-cards";
import { ActivityFilter } from "./activity-filter";
import { ActivityTable } from "./activity-table";

export function ActivityList() {
  const params = useSearchParams();
  const filter = toFilter(params.get("filter"));
  return (
    <>
      <ActivityFilter filter={filter} />
      <ActivityPageView filter={filter} cursor={params.get("cursor") ?? undefined} />
    </>
  );
}

function ActivityPageView({ filter, cursor }: { filter: Filter; cursor?: string }) {
  const { data, error, isFetching, refetch } = useQuery(activityQueries.list(filter, cursor));
  const isWide = useMediaQuery("(min-width: 48rem)");

  if (!data && error) {
    const { message, referenceId } = handleApiError(error);
    return (
      <ErrorState
        title="Activity didn't load"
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
        <span className="sr-only">Loading activity…</span>
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} className="h-[52px]" />
        ))}
      </div>
    );
  }

  const { entries, nextCursor } = data;
  const query = filter === "all" ? {} : { filter };
  return (
    <>
      {entries.length === 0 ? (
        <EmptyState
          icon={History}
          title={cursor ? "Nothing older" : filter === "failures" ? "No failures" : "No activity yet"}
        >
          {cursor
            ? "Go back to the newest entries."
            : filter === "failures"
              ? "Failed emails, drafts and PDFs appear here with a reference."
              : "Each change to a proposal is recorded here."}
        </EmptyState>
      ) : (
        <section aria-label="Activity" className="overflow-hidden rounded-card border border-line bg-surface">
          {isWide ? <ActivityTable entries={entries} /> : <ActivityCards entries={entries} />}
        </section>
      )}
      {(cursor || nextCursor) && (
        <nav aria-label="Pages" className="flex justify-between gap-2">
          {cursor && (
            <Button asChild variant="secondary">
              <Link href={{ pathname: "/dashboard/activity", query }}>Newest</Link>
            </Button>
          )}
          {nextCursor && (
            <Button asChild variant="secondary" className="ml-auto">
              <Link href={{ query: { ...query, cursor: nextCursor } }}>Older</Link>
            </Button>
          )}
        </nav>
      )}
    </>
  );
}
