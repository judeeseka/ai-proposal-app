import { Router } from "express";
import { getOverview, getPerformance } from "../controllers/overview-controller.js";
import { requireUser } from "../middlewares/session-middleware.js";
import { validate } from "../middlewares/validate-middleware.js";
import { getPerformanceSchema, noInputSchema } from "../utils/validators.js";

export const overviewRoutes = Router();

overviewRoutes.use(requireUser);
overviewRoutes.get("/", validate(noInputSchema), getOverview);
overviewRoutes.get("/performance", validate(getPerformanceSchema), getPerformance);
