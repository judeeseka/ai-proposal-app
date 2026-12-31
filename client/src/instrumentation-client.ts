import * as Sentry from "@sentry/nextjs";
import { monitoringOptions } from "@/lib/monitoring";

/** These record page addresses, console output and visits, which can hold private data. */
const unwanted = new Set(["Breadcrumbs", "Console", "HttpContext", "BrowserSession"]);

Sentry.init({
  ...monitoringOptions,
  integrations: (defaults) => defaults.filter(({ name }) => !unwanted.has(name)),
});
