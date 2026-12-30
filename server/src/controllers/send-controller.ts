import type { Request } from "express";
import { currentUser } from "../middlewares/session-middleware.js";
import type { Validated } from "../middlewares/validate-middleware.js";
import { revokeLinks, sendProposal } from "../services/send-service.js";
import type { IdRequest, SendProposalRequest } from "../utils/validators.js";

export const postSend = async (req: Request, res: Validated<SendProposalRequest>) => {
  const { params, idempotencyKey } = res.locals.validated;
  res.json({ delivery: await sendProposal(currentUser(req), params.id, idempotencyKey) });
};

export const postRevokeLink = async (req: Request, res: Validated<IdRequest>) => {
  await revokeLinks(currentUser(req), res.locals.validated.params.id);
  res.status(204).end();
};
