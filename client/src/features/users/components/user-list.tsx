"use client";

import { useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useMediaQuery } from "@/hooks/use-media-query";
import { handleApiError } from "@/lib/handle-api-error";
import { userQueries } from "../api/queries/users";
import { UserCards } from "./user-cards";
import { UserTable } from "./user-table";

export function UserList() {
  const { data: users, error, isFetching, refetch } = useQuery(userQueries.list());
  // Only one form is rendered, so each row has one set of actions and dialogs.
  const isWide = useMediaQuery("(min-width: 48rem)");

  if (!users && error) {
    const { message, referenceId } = handleApiError(error);
    return (
      <ErrorState
        title="Users didn't load"
        message={message}
        referenceId={referenceId}
        onRetry={() => refetch()}
        busy={isFetching}
      />
    );
  }

  if (!users) {
    return (
      <div role="status" className="grid gap-4 rounded-card border border-line bg-surface p-4">
        <span className="sr-only">Loading users…</span>
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} className="h-[52px]" />
        ))}
      </div>
    );
  }

  if (users.length === 0) {
    return (
      <EmptyState icon={Users} title="No users yet">
        Invite someone to get started.
      </EmptyState>
    );
  }

  return (
    <section aria-label="Users" className="overflow-hidden rounded-card border border-line bg-surface">
      {isWide ? <UserTable users={users} /> : <UserCards users={users} />}
    </section>
  );
}
