import { Router } from "express";
import { getActivity } from "../controllers/activity-controller.js";
import { requireUser } from "../middlewares/session-middleware.js";
import { validate } from "../middlewares/validate-middleware.js";
import { listActivitySchema } from "../utils/validators.js";

export const activityRoutes = Router();

activityRoutes.use(requireUser);
activityRoutes.get("/", validate(listActivitySchema), getActivity);
