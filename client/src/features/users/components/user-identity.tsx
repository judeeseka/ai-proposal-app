"use client";

import { InitialAvatar } from "@/components/common/initial-avatar";
import { useCurrentUser } from "@/providers/current-user-provider";
import type { User } from "../types";

export function UserIdentity({ user }: { user: User }) {
  const currentUser = useCurrentUser();
  return (
    <div className="flex min-w-0 items-center gap-3">
      <InitialAvatar name={user.name} />
      <div className="min-w-0">
        <p className="font-medium wrap-anywhere">
          {user.name}
          {user.id === currentUser.id && <span className="font-normal text-ink-muted"> (you)</span>}
        </p>
        <p className="text-xs wrap-anywhere text-ink-muted">{user.email}</p>
      </div>
    </div>
  );
}
