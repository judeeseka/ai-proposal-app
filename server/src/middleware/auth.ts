import { and, eq, gt } from "drizzle-orm";
import type { CookieOptions, RequestHandler } from "express";
import type { Db } from "../db/client.js";
import { sessions, users } from "../db/schema.js";
import { forbidden, unauthenticated } from "../lib/errors.js";
import { hashToken } from "../lib/tokens.js";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: "salesperson" | "approver";
};

declare module "express-serve-static-core" {
  interface Request {
    user?: SessionUser;
  }
}

/** The __Host- prefix makes browsers insist on Secure and refuse the cookie from any other host. */
export function sessionCookie(production: boolean): {
  name: string;
  options: CookieOptions;
} {
  return {
    name: production ? "__Host-session" : "session",
    options: { httpOnly: true, secure: production, sameSite: "lax", path: "/" },
  };
}

/** Reads the user on every request, so deactivation and role changes apply immediately. */
export const requireUser =
  (db: Db, cookieName: string): RequestHandler =>
  async (req, _res, next) => {
    const token: unknown = req.cookies?.[cookieName];
    if (typeof token !== "string") throw unauthenticated();
    const [user] = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(
        and(
          eq(sessions.tokenHash, hashToken(token)),
          gt(sessions.expiresAt, new Date()),
          eq(users.status, "active"),
        ),
      );
    if (!user) throw unauthenticated();
    req.user = user;
    next();
  };

export const requireRole =
  (role: SessionUser["role"]): RequestHandler =>
  (req, _res, next) => {
    if (req.user?.role !== role) throw forbidden();
    next();
  };

export function currentUser(req: { user?: SessionUser }): SessionUser {
  if (!req.user) throw unauthenticated();
  return req.user;
}
