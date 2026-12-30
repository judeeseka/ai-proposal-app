import type { Request } from "express";
import { rateLimit } from "express-rate-limit";
import { AppError } from "../lib/errors.js";

const shared = {
  windowMs: 15 * 60 * 1000,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: () => {
    throw new AppError(429, "rate_limited", "Too many attempts. Please wait 15 minutes and try again.");
  },
} as const;

/** Counts live in memory, which is correct while the API runs as a single instance. */
export const limitByIp = (limit: number) => rateLimit({ ...shared, limit });

/** Covers the case where forwarded addresses are shared or forged. Successful sign-ins don't count. */
export const limitByEmail = (limit: number) =>
  rateLimit({
    ...shared,
    limit,
    skipSuccessfulRequests: true,
    keyGenerator: (req: Request) => {
      const email: unknown = req.body?.email;
      return typeof email === "string" ? email.trim().toLowerCase().slice(0, 254) : "";
    },
  });
