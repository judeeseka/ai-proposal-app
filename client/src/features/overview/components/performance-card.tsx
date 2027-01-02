"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Card } from "@/components/common/card";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { handleApiError } from "@/lib/handle-api-error";
import { cn } from "@/lib/utils";
import { overviewQueries } from "../api/queries/overview";
import { periodViews, toPeriod } from "../utils";
import { PeriodFilter } from "./period-filter";
import { ProposalChart } from "./proposal-chart";

/** Proposals created and accepted over the chosen period. */
export function PerformanceCard() {
  const period = toPeriod(useSearchParams().get("period"));
  const { data, error, isFetching, isPlaceholderData, refetch } = useQuery(overviewQueries.performance(period));
  const failure = !data && error ? handleApiError(error) : null;

  return (
    <Card title="Performance" description={periodViews[period].description}>
      <PeriodFilter period={period} />
      {failure ? (
        <ErrorState
          title="Performance didn't load"
          message={failure.message}
          referenceId={failure.referenceId}
          onRetry={() => refetch()}
          busy={isFetching}
        />
      ) : data ? (
        <div aria-busy={isPlaceholderData} className={cn("min-w-0", isPlaceholderData && "opacity-60")}>
          {/* While a new period loads, the bars are still the old one's, so they carry their own period. */}
          <ProposalChart key={data.period} bars={data.bars} period={data.period} />
        </div>
      ) : (
        <div role="status">
          <span className="sr-only">Loading performance…</span>
          <Skeleton className="h-48" />
        </div>
      )}
    </Card>
  );
}
