import * as Sentry from "@sentry/node";
import { env } from "./env.js";

/** Link tokens follow a #, and email addresses appear in some provider errors. */
const scrubText = (text: string) =>
  text.replace(/#[\w-]{20,}/g, "#[removed]").replace(/[^\s@<>"'(),:;]+@[^\s@<>"'(),:;]+\.[a-z]{2,}/gi, "[email]");

function scrub<T>(value: T): T {
  if (typeof value === "string") return scrubText(value) as T;
  if (Array.isArray(value)) return value.map(scrub) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, scrub(item)])) as T;
  }
  return value;
}

/** Errors only: no tracing, and nothing about the request or the person. */
export const monitoringOptions = (dsn: string | undefined): Sentry.NodeOptions => ({
  dsn,
  enabled: Boolean(dsn),
  environment: env.NODE_ENV,
  // The defaults attach requests, cookies and console output. Errors are reported by hand instead.
  defaultIntegrations: false,
  enableOpenTelemetrySetup: false,
  maxBreadcrumbs: 0,
  dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
  beforeSend(event) {
    delete event.request;
    delete event.user;
    delete event.breadcrumbs;
    delete event.server_name;
    event.exception = scrub(event.exception);
    event.extra = scrub(event.extra);
    event.tags = scrub(event.tags);
    return event;
  },
});

export const startMonitoring = () => void Sentry.init(monitoringOptions(env.SENTRY_DSN));

/** Call before the process exits, so the last error isn't lost. */
export const flushMonitoring = async () => void (await Sentry.flush(2000));
