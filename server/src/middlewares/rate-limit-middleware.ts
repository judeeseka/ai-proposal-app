import { isIP } from "node:net";
import type { Request } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { limits } from "../config/rate-limiters.js";
import { RateLimitError } from "../utils/errors/http-error.js";
import { logger } from "../utils/logger.js";
import { currentUser } from "./session-middleware.js";
import { hashToken } from "../utils/tokens.js";

const shared = {
  windowMs: limits.windowMs,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: () => {
    throw new RateLimitError();
  },
} as const;

/**
 * Every request arrives from the Next.js server, so its own address says nothing about the visitor.
 * The proxy passes the visitor's address on, and requireApiKey has already proved the proxy sent it.
 */
function visitorKey(req: Request) {
  const ip = req.get("x-client-ip") ?? "";
  if (isIP(ip)) return ipKeyGenerator(ip);
  logger.warn({ path: req.path }, "Visitor address missing, so no address limit was applied");
  return undefined;
}

const bodyText = (req: Request, field: string) => {
  const value: unknown = req.body?.[field];
  return typeof value === "string" ? value : "";
};

/** Without an address there is no limit here. One shared count would lock everyone out together. */
export const limitLoginByIp = rateLimit({
  ...shared,
  limit: limits.loginPerIp,
  skip: (req) => !visitorKey(req),
  keyGenerator: (req) => visitorKey(req) ?? "",
});

/** Still applies when the address is unknown or an attacker uses many. */
export const limitLoginByEmail = rateLimit({
  ...shared,
  limit: limits.loginPerEmail,
  keyGenerator: (req) => bodyText(req, "email").trim().toLowerCase().slice(0, 254),
});

export const limitLinks = rateLimit({
  ...shared,
  limit: limits.linkChecks,
  keyGenerator: (req) => visitorKey(req) ?? hashToken(bodyText(req, "token")),
});

/** Counts every request, because creating a PDF is slow. */
export const limitClientPdf = rateLimit({
  ...shared,
  skipSuccessfulRequests: false,
  limit: limits.pdfsPerClient,
  keyGenerator: (req) => visitorKey(req) ?? hashToken(bodyText(req, "token")),
});

/** Counts every request. Runs after requireUser. */
const limitPerUser = (limit: number) =>
  rateLimit({ ...shared, skipSuccessfulRequests: false, limit, keyGenerator: (req) => currentUser(req).id });

export const limitGeneration = limitPerUser(limits.generationsPerUser);
export const limitRegeneration = limitPerUser(limits.regenerationsPerUser);
export const limitNotes = limitPerUser(limits.notesPerUser);
export const limitPdf = limitPerUser(limits.pdfsPerUser);
