import { Router } from "express";
import { getOverview } from "../controllers/overview-controller.js";
import { requireUser } from "../middlewares/session-middleware.js";
import { validate } from "../middlewares/validate-middleware.js";
import { noInputSchema } from "../utils/validators.js";

export const overviewRoutes = Router();

overviewRoutes.use(requireUser);
overviewRoutes.get("/", validate(noInputSchema), getOverview);
