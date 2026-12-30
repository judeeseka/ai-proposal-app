import { Router } from "express";
import { getProposalById } from "../controllers/proposal-controller.js";
import { requireUser } from "../middlewares/session-middleware.js";
import { validate } from "../middlewares/validate-middleware.js";
import { idSchema } from "../utils/validators.js";

export const proposalRoutes = Router();

proposalRoutes.use(requireUser);
proposalRoutes.get("/:id", validate(idSchema), getProposalById);
