import type { Request } from "express";
import { currentUser } from "../middlewares/session-middleware.js";
import type { Validated } from "../middlewares/validate-middleware.js";
import {
  createProposal,
  getProposal,
  listProposals,
  updateIntake,
} from "../services/proposal-service.js";
import type {
  CreateProposalRequest,
  IdRequest,
  ListProposalsRequest,
  UpdateIntakeRequest,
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
  res: Validated<IdRequest>,
) => {
  res.json({
    proposal: await getProposal(
      currentUser(req),
      res.locals.validated.params.id,
    ),
  });
};

export const patchIntake = async (
  req: Request,
  res: Validated<UpdateIntakeRequest>,
) => {
  const { params, body } = res.locals.validated;
  await updateIntake(currentUser(req), params.id, body);
  res.status(204).end();
};
