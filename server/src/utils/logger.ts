import { pino } from "pino";
import { env } from "../config/env.js";

const levels = { development: "debug", production: "info", test: "silent" };

export const logger = pino({
  level: levels[env.NODE_ENV],
  // A safety net. Callers must still not log tokens, passwords or proposal text.
  redact: ["password", "token", "cookie", "authorization", "*.password", "*.token", "*.cookie", "*.authorization"],
  transport: env.NODE_ENV === "development" ? { target: "pino-pretty" } : undefined,
});
