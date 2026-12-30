import { Router } from "express";
import { getApprovals } from "../controllers/approval-controller.js";
import { requireRole } from "../middlewares/role-middleware.js";
import { requireUser } from "../middlewares/session-middleware.js";
import { validate } from "../middlewares/validate-middleware.js";
import { noInputSchema } from "../utils/validators.js";

export const approvalRoutes = Router();

approvalRoutes.use(requireUser, requireRole("approver"));
approvalRoutes.get("/", validate(noInputSchema), getApprovals);
