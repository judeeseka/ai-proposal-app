import type { Request } from "express";
import type { Validated } from "../middlewares/validate-middleware.js";
import { getClientPdf, respond, viewProposal } from "../services/client-review-service.js";
import { sendPdf } from "../utils/send-pdf.js";
import type { ClientDecisionRequest, ClientLinkRequest } from "../utils/validators.js";

export const postView = async (_req: Request, res: Validated<ClientLinkRequest>) => {
  res.json(await viewProposal(res.locals.validated.body.token));
};

export const postPdf = async (_req: Request, res: Validated<ClientLinkRequest>) => {
  sendPdf(res, await getClientPdf(res.locals.validated.body.token));
};

export const postClientDecision = async (_req: Request, res: Validated<ClientDecisionRequest>) => {
  res.json(await respond(res.locals.validated.body));
};
