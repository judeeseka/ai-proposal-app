"use client";

import { useQuery } from "@tanstack/react-query";
import { ErrorState } from "@/components/common/error-state";
import { RoleGate } from "@/components/rbac/role-gate";
import { Skeleton } from "@/components/ui/skeleton";
import { handleApiError } from "@/lib/handle-api-error";
import { overviewQueries } from "../api/queries/overview";
import { ActionList } from "./action-list";
import { DecisionList } from "./decision-list";
import { PerformanceCard } from "./performance-card";
import { StatCards } from "./stat-cards";

export function OverviewView() {
  const { data, error, isFetching, refetch } = useQuery(overviewQueries.detail());

  if (!data && error) {
    const { message, referenceId } = handleApiError(error);
    return (
      <ErrorState
        title="Overview didn't load"
        message={message}
        referenceId={referenceId}
        onRetry={() => refetch()}
        busy={isFetching}
      />
    );
  }

  if (!data) {
    return (
      <div role="status" className="grid gap-6">
        <span className="sr-only">Loading overview…</span>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          {[0, 1, 2, 3].map((card) => (
            <Skeleton key={card} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-48" />
      </div>
    );
  }

  return (
    <>
      <StatCards counts={data.counts} />
      <ActionList actions={data.actions} />
      <RoleGate role="approver">
        <DecisionList />
      </RoleGate>
      <PerformanceCard performance={data.performance} />
    </>
  );
}
