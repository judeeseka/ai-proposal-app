import { Router } from "express";
import {
  getUsers,
  postDeactivate,
  postReactivate,
  postResendInvite,
  postResetLink,
  postUser,
} from "../controllers/user-controller.js";
import { requireRole } from "../middlewares/role-middleware.js";
import { requireUser } from "../middlewares/session-middleware.js";
import { validate } from "../middlewares/validate-middleware.js";
import { idSchema, inviteUserSchema, noInputSchema, resendInviteSchema } from "../utils/validators.js";

export const userRoutes = Router();

userRoutes.use(requireUser, requireRole("approver"));
userRoutes.get("/", validate(noInputSchema), getUsers);
userRoutes.post("/", validate(inviteUserSchema), postUser);
userRoutes.post("/:id/resend-invite", validate(resendInviteSchema), postResendInvite);
userRoutes.post("/:id/reset-link", validate(idSchema), postResetLink);
userRoutes.post("/:id/deactivate", validate(idSchema), postDeactivate);
userRoutes.post("/:id/reactivate", validate(idSchema), postReactivate);
