import type { ErrorEvent } from "@sentry/nextjs";

/** Link tokens follow a #, and email addresses can appear in error messages. */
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

/** Shared by the browser and the Next.js server. Errors only, with nothing about the request or the person. */
export const monitoringOptions = {
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
  maxBreadcrumbs: 0,
  // Without tracing, the headers that link requests together have no use.
  tracePropagationTargets: [],
  dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
  beforeSend(event: ErrorEvent) {
    delete event.request;
    delete event.user;
    delete event.breadcrumbs;
    delete event.server_name;
    event.message = scrub(event.message);
    event.transaction = scrub(event.transaction);
    event.exception = scrub(event.exception);
    event.contexts = scrub(event.contexts);
    event.extra = scrub(event.extra);
    event.tags = scrub(event.tags);
    return event;
  },
};
