import type { RequestHandler } from "express";
import { AppError } from "../lib/errors.js";

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

/** Browsers send Origin on every request that changes data, so a missing one is refused too. */
export const requireOrigin =
  (appUrl: string): RequestHandler =>
  (req, _res, next) => {
    if (safeMethods.has(req.method) || req.get("origin") === appUrl)
      return next();
    throw new AppError(
      403,
      "bad_origin",
      "This request came from an unexpected address.",
    );
  };
