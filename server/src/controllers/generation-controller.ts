import type { Request } from "express";
import { currentUser } from "../middlewares/session-middleware.js";
import type { Validated } from "../middlewares/validate-middleware.js";
import { startGeneration } from "../services/generation-service.js";
import type { GenerateRequest } from "../utils/validators.js";

/** Answers before Claude does. The page follows the run through GET /proposals/:id. */
export const postGenerate = async (req: Request, res: Validated<GenerateRequest>) => {
  const { params, body } = res.locals.validated;
  res.status(202).json(await startGeneration(currentUser(req), params.id, body.replace));
};
