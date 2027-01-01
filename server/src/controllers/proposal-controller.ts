import type { Request } from "express";
import { currentUser } from "../middlewares/session-middleware.js";
import type { Validated } from "../middlewares/validate-middleware.js";
import { getProposalPdf } from "../services/pdf-service.js";
import {
  createProposal,
  getProposal,
  listProposals,
  updateIntake,
  updateTerm,
} from "../services/proposal-service.js";
import { createVersion } from "../services/version-service.js";
import { sendPdf } from "../utils/send-pdf.js";
import type {
  CreateProposalRequest,
  GetProposalRequest,
  IdRequest,
  ListProposalsRequest,
  UpdateIntakeRequest,
  UpdateTermRequest,
} from "../utils/validators.js";

export const getProposals = async (
  req: Request,
  res: Validated<ListProposalsRequest>,
) => {
  res.json(await listProposals(currentUser(req), res.locals.validated.query));
};

export const postProposal = async (
  req: Request,
  res: Validated<CreateProposalRequest>,
) => {
  res
    .status(201)
    .json(await createProposal(currentUser(req), res.locals.validated.body));
};

export const getProposalById = async (
  req: Request,
  res: Validated<GetProposalRequest>,
) => {
  const { params, query } = res.locals.validated;
  res.json({
    proposal: await getProposal(currentUser(req), params.id, query.version),
  });
};

export const getPdf = async (req: Request, res: Validated<GetProposalRequest>) => {
  const { params, query } = res.locals.validated;
  sendPdf(res, await getProposalPdf(currentUser(req), params.id, query.version));
};

export const postVersion = async (req: Request, res: Validated<IdRequest>) => {
  res
    .status(201)
    .json(await createVersion(currentUser(req), res.locals.validated.params.id));
};

export const patchIntake = async (
  req: Request,
  res: Validated<UpdateIntakeRequest>,
) => {
  const { params, body } = res.locals.validated;
  await updateIntake(currentUser(req), params.id, body);
  res.status(204).end();
};

export const patchTerm = async (req: Request, res: Validated<UpdateTermRequest>) => {
  const { params, body } = res.locals.validated;
  await updateTerm(currentUser(req), params, body);
  res.status(204).end();
};
