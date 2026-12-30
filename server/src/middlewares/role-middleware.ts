import type { RequestHandler } from "express";
import type { SessionUser } from "../services/auth-service.js";
import { ForbiddenError } from "../utils/errors/http-error.js";

/** Runs after requireUser. */
export const requireRole =
  (role: SessionUser["role"]): RequestHandler =>
  (req, _res, next) => {
    if (req.user?.role !== role) throw new ForbiddenError();
    next();
  };
