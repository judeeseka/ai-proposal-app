"use client";

import { LoaderCircle } from "lucide-react";
import { useIsSlow } from "@/hooks/use-is-slow";

export function WakingMessage() {
  return (
    <div className="flex gap-3 rounded-control bg-info-soft px-3 py-2 text-[13px] text-info">
      <LoaderCircle aria-hidden className="mt-0.5 size-4 shrink-0 motion-safe:animate-spin" />
      <div>
        <p className="font-medium">Starting up</p>
        <p>This can take about a minute after a quiet spell. You don&apos;t need to refresh.</p>
      </div>
    </div>
  );
}

/**
 * The API sleeps when nobody uses it. This explains the wait once a request is slow.
 * Always render it, because screen readers announce text only when it appears inside an existing status.
 */
export function WakingNotice({ pending = true }: { pending?: boolean }) {
  const slow = useIsSlow(pending);
  return (
    <div role="status" className="empty:hidden">
      {slow && <WakingMessage />}
    </div>
  );
}
