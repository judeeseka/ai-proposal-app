import type { Request } from "express";
import { currentUser } from "../middlewares/session-middleware.js";
import type { Validated } from "../middlewares/validate-middleware.js";
import { decideApproval, submitProposal } from "../services/approval-service.js";
import type { DecideApprovalRequest, IdRequest } from "../utils/validators.js";

export const postSubmit = async (req: Request, res: Validated<IdRequest>) => {
  await submitProposal(currentUser(req), res.locals.validated.params.id);
  res.status(204).end();
};

export const postDecision = async (req: Request, res: Validated<DecideApprovalRequest>) => {
  const { params, body } = res.locals.validated;
  await decideApproval(currentUser(req), params.id, body);
  res.status(204).end();
};
