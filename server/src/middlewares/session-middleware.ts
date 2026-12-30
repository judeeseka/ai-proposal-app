import type { Request, RequestHandler } from "express";
import { sessionCookie } from "../config/session-cookie.js";
import { findSessionUser, type SessionUser } from "../services/auth-service.js";
import { UnauthorizedError } from "../utils/errors/http-error.js";

declare module "express-serve-static-core" {
  interface Request {
    user?: SessionUser;
  }
}

/** Reads the user on every request, so deactivation and role changes apply immediately. */
export const requireUser: RequestHandler = async (req, _res, next) => {
  const token: unknown = req.cookies?.[sessionCookie.name];
  const user = typeof token === "string" ? await findSessionUser(token) : undefined;
  if (!user) throw new UnauthorizedError();
  req.user = user;
  next();
};

export function currentUser(req: Request): SessionUser {
  if (!req.user) throw new UnauthorizedError();
  return req.user;
}
