import type { CookieOptions } from "express";
import { env } from "./env.js";

const production = env.NODE_ENV === "production";

export const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

/** The __Host- prefix makes browsers insist on Secure and refuse the cookie from any other host. */
export const sessionCookie: { name: string; options: CookieOptions } = {
  name: production ? "__Host-session" : "session",
  options: { httpOnly: true, secure: production, sameSite: "lax", path: "/" },
};
