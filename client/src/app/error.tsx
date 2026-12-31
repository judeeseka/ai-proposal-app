"use client";

import { captureException } from "@sentry/nextjs";
import { useEffect } from "react";
import { ErrorState } from "@/components/common/error-state";

/** At the root so it also covers the dashboard layout, which loads the signed-in user. */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : undefined;
  useEffect(() => {
    // An error with a digest happened on the server, which already reported it.
    if (!digest) captureException(error);
  }, [error, digest]);
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <ErrorState
        title="This page didn't load"
        message="The server may be restarting. Wait a moment, then try again."
        referenceId={digest}
        onRetry={retry}
      />
    </main>
  );
}
