import type { Request, Response } from "express";
import { SESSION_MS, sessionCookie } from "../config/session-cookie.js";
import { currentUser } from "../middlewares/session-middleware.js";
import type { Validated } from "../middlewares/validate-middleware.js";
import { checkLink, login, logout, setPassword } from "../services/auth-service.js";
import type { CheckLinkRequest, LoginRequest, SetPasswordRequest } from "../utils/validators.js";

export const postLogin = async (_req: Request, res: Validated<LoginRequest>) => {
  const { email, password } = res.locals.validated.body;
  const { token, user } = await login(email, password);
  res.cookie(sessionCookie.name, token, { ...sessionCookie.options, maxAge: SESSION_MS }).json({ user });
};

export const postLogout = async (req: Request, res: Response) => {
  await logout(currentUser(req).id, req.cookies[sessionCookie.name]);
  res.clearCookie(sessionCookie.name, sessionCookie.options).status(204).end();
};

export const getMe = (req: Request, res: Response) => {
  res.json({ user: currentUser(req) });
};

export const postCheckLink = async (_req: Request, res: Validated<CheckLinkRequest>) => {
  const { name, email, purpose } = await checkLink(res.locals.validated.body.token);
  res.json({ name, email, purpose });
};

export const postSetPassword = async (_req: Request, res: Validated<SetPasswordRequest>) => {
  const { token, password } = res.locals.validated.body;
  await setPassword(token, password);
  res.status(204).end();
};
