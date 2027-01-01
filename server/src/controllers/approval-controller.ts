import type { Request, Response } from "express";
import { currentUser } from "../middlewares/session-middleware.js";
import type { Validated } from "../middlewares/validate-middleware.js";
import { askApprover, decideApproval, getApprovalQueue, resendEmails, submitProposal } from "../services/approval-service.js";
import type { AskApproverRequest, DecideApprovalRequest, IdRequest, SubmitRequest } from "../utils/validators.js";

export const getApprovals = async (req: Request, res: Response) => {
  res.json(await getApprovalQueue(currentUser(req)));
};

export const postSubmit = async (req: Request, res: Validated<SubmitRequest>) => {
  const { params, body } = res.locals.validated;
  res.json({ notifications: await submitProposal(currentUser(req), params.id, body?.approverId) });
};

export const postApprover = async (req: Request, res: Validated<AskApproverRequest>) => {
  const { params, body } = res.locals.validated;
  res.json({ notifications: await askApprover(currentUser(req), params.id, body) });
};

export const postResend = async (req: Request, res: Validated<IdRequest>) => {
  res.json({ notifications: await resendEmails(currentUser(req), res.locals.validated.params.id) });
};

export const postDecision = async (req: Request, res: Validated<DecideApprovalRequest>) => {
  const { params, body } = res.locals.validated;
  res.json({ notifications: await decideApproval(currentUser(req), params.id, body) });
};
