import { Router } from "express";
import { getMe, postCheckLink, postLogin, postLogout, postSetPassword } from "../controllers/auth-controller.js";
import { limitLinksByIp, limitLoginByEmail, limitLoginByIp } from "../middlewares/rate-limit-middleware.js";
import { requireUser } from "../middlewares/session-middleware.js";
import { validate } from "../middlewares/validate-middleware.js";
import { checkLinkSchema, loginSchema, noInputSchema, setPasswordSchema } from "../utils/validators.js";

export const authRoutes = Router();

authRoutes.post("/login", limitLoginByIp, limitLoginByEmail, validate(loginSchema), postLogin);
authRoutes.post("/logout", requireUser, validate(noInputSchema), postLogout);
authRoutes.get("/me", requireUser, validate(noInputSchema), getMe);
authRoutes.post("/token/check", limitLinksByIp, validate(checkLinkSchema), postCheckLink);
authRoutes.post("/set-password", limitLinksByIp, validate(setPasswordSchema), postSetPassword);
