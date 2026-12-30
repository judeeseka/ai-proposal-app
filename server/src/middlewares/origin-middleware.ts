import type { RequestHandler } from "express";
import { env } from "../config/env.js";
import { ForbiddenError } from "../utils/errors/http-error.js";

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

/** Browsers send Origin on every request that changes data, so a missing one is refused too. */
export const requireOrigin: RequestHandler = (req, _res, next) => {
  if (safeMethods.has(req.method) || req.get("origin") === env.APP_URL) return next();
  throw new ForbiddenError("This request came from an unexpected address.", "bad_origin");
};
