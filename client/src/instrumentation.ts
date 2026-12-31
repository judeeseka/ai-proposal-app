import * as Sentry from "@sentry/nextjs";
import type { Instrumentation } from "next";
import { monitoringOptions } from "@/lib/monitoring";

export function register() {
  // The defaults attach requests and cookies. Next.js reports errors through onRequestError instead.
  Sentry.init({
    ...monitoringOptions,
    defaultIntegrations: false,
    enableOpenTelemetrySetup: false,
    // Only tracing needs these hooks, and they warn at startup because Next.js bundles them.
    enableRuntimeChannelInjection: false,
  });
}

/** Errors while rendering pages on the server. The digest is the reference that the error page shows. */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : undefined;
  Sentry.withScope((scope) => {
    scope.setTag("referenceId", digest);
    // The query can hold a return address, so only the path is passed on.
    const path = request.path.split("?")[0] ?? "";
    Sentry.captureRequestError(error, { ...request, path, headers: {} }, context);
  });
};
