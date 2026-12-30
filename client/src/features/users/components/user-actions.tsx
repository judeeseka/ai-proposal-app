"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/providers/current-user-provider";
import { useReactivateUser, useResendInvite } from "../hooks/use-user-mutations";
import type { User } from "../types";
import { DeactivateUserDialog } from "./deactivate-user-dialog";
import { ResetLinkDialog } from "./reset-link-dialog";

export function UserActions({ user }: { user: User }) {
  const currentUser = useCurrentUser();
  const resend = useResendInvite();
  const reactivate = useReactivateUser();
  const group = useRef<HTMLDivElement>(null);
  const shownStatus = useRef(user.status);

  // A status change replaces the button that was just used. Keep keyboard users in the same row.
  useEffect(() => {
    if (shownStatus.current === user.status) return;
    shownStatus.current = user.status;
    if (document.activeElement === document.body) group.current?.focus();
  }, [user.status]);

  return (
    <div
      ref={group}
      role="group"
      aria-label={`Actions for ${user.name}`}
      tabIndex={-1}
      className="flex flex-wrap gap-2 md:flex-nowrap md:justify-end"
    >
      {user.status === "invited" && (
        <Button
          variant="secondary"
          onClick={() => resend.mutate(user)}
          disabled={resend.isPending}
          aria-label={`Resend invite to ${user.name}`}
        >
          {resend.isPending ? "Sending…" : "Resend invite"}
        </Button>
      )}
      {user.status === "active" && <ResetLinkDialog user={user} />}
      {user.status === "deactivated" && (
        <Button
          variant="secondary"
          onClick={() => reactivate.mutate(user)}
          disabled={reactivate.isPending}
          aria-label={`Reactivate ${user.name}`}
        >
          Reactivate
        </Button>
      )}
      {user.status !== "deactivated" && user.id !== currentUser.id && <DeactivateUserDialog user={user} />}
    </div>
  );
}
