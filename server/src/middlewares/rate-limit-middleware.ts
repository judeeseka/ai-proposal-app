import type { Request } from "express";
import { rateLimit } from "express-rate-limit";
import { limits } from "../config/rate-limiters.js";
import { RateLimitError } from "../utils/errors/http-error.js";

const shared = {
  windowMs: limits.windowMs,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: () => {
    throw new RateLimitError();
  },
} as const;

export const limitLoginByIp = rateLimit({ ...shared, limit: limits.loginPerIp });
export const limitLinksByIp = rateLimit({ ...shared, limit: limits.linksPerIp });

/** Covers the case where addresses are shared or forged. Successful sign-ins don't count. */
export const limitLoginByEmail = rateLimit({
  ...shared,
  limit: limits.loginPerEmail,
  skipSuccessfulRequests: true,
  keyGenerator: (req: Request) => {
    const email: unknown = req.body?.email;
    return typeof email === "string" ? email.trim().toLowerCase().slice(0, 254) : "";
  },
});
