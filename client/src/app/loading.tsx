import { Logo } from "@/components/common/logo";
import { WakingMessage } from "@/components/common/waking-notice";
import { Skeleton } from "@/components/ui/skeleton";

/** At the root so it also covers the dashboard layout, which waits for the signed-in user. */
export default function Loading() {
  return (
    <main className="mx-auto grid w-full max-w-md gap-6 px-4 py-10">
      <Logo />
      {/* React never runs effects in a loading screen, so CSS delays the message here. */}
      <div role="status" className="animate-appear-late">
        <WakingMessage />
      </div>
      <div className="grid gap-4">
        <span role="status" className="sr-only">
          Loading…
        </span>
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-40" />
      </div>
    </main>
  );
}
