import { type RequestHandler, Router } from "express";
import type { Db } from "../../db/client.js";
import { currentUser, type sessionCookie } from "../../middleware/auth.js";
import { limitByEmail, limitByIp } from "../../middleware/rateLimit.js";
import { checkLink, login, logout, SESSION_MS, setPassword } from "./service.js";
import { loginBody, setPasswordBody, tokenBody } from "./validation.js";

export function authRoutes(db: Db, cookie: ReturnType<typeof sessionCookie>, signedIn: RequestHandler) {
  const router = Router();
  const linkLimit = limitByIp(50);

  router.post("/login", limitByIp(50), limitByEmail(10), async (req, res) => {
    const { email, password } = loginBody.parse(req.body);
    const { token, user } = await login(db, email, password);
    res.cookie(cookie.name, token, { ...cookie.options, maxAge: SESSION_MS }).json({ user });
  });

  router.post("/logout", signedIn, async (req, res) => {
    await logout(db, currentUser(req).id, req.cookies[cookie.name]);
    res.clearCookie(cookie.name, cookie.options).status(204).end();
  });

  router.get("/me", signedIn, (req, res) => {
    res.json({ user: currentUser(req) });
  });

  router.post("/token/check", linkLimit, async (req, res) => {
    const { name, email, purpose } = await checkLink(db, tokenBody.parse(req.body).token);
    res.json({ name, email, purpose });
  });

  router.post("/set-password", linkLimit, async (req, res) => {
    const { token, password } = setPasswordBody.parse(req.body);
    await setPassword(db, token, password);
    res.status(204).end();
  });

  return router;
}
