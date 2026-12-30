import type { Request } from "express";
import { currentUser } from "../middlewares/session-middleware.js";
import type { Validated } from "../middlewares/validate-middleware.js";
import { getProposal } from "../services/proposal-service.js";
import type { IdRequest } from "../utils/validators.js";

export const getProposalById = async (req: Request, res: Validated<IdRequest>) => {
  res.json({ proposal: await getProposal(currentUser(req), res.locals.validated.params.id) });
};
