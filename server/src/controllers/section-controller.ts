import type { Request } from "express";
import { currentUser } from "../middlewares/session-middleware.js";
import type { Validated } from "../middlewares/validate-middleware.js";
import { startRegeneration } from "../services/generation-service.js";
import { checkConflict } from "../services/conflict-service.js";
import { checkWarning, chooseText, updateSection } from "../services/section-service.js";
import type {
  CheckConflictRequest,
  CheckWarningRequest,
  ChooseTextRequest,
  RegenerateSectionRequest,
  UpdateSectionRequest,
} from "../utils/validators.js";

export const patchSection = async (req: Request, res: Validated<UpdateSectionRequest>) => {
  const { params, body } = res.locals.validated;
  await updateSection(currentUser(req), params, body);
  res.status(204).end();
};

/** Answers before Claude does, like postGenerate. */
export const postRegenerate = async (req: Request, res: Validated<RegenerateSectionRequest>) => {
  const { params, body } = res.locals.validated;
  res.status(202).json(await startRegeneration(currentUser(req), params.id, params.kind, body.instruction));
};

export const postChoice = async (req: Request, res: Validated<ChooseTextRequest>) => {
  const { params, body } = res.locals.validated;
  await chooseText(currentUser(req), params, body);
  res.status(204).end();
};

export const postCheck = async (req: Request, res: Validated<CheckWarningRequest>) => {
  const { params, body } = res.locals.validated;
  await checkWarning(currentUser(req), params, body);
  res.status(204).end();
};

export const postConflictCheck = async (req: Request, res: Validated<CheckConflictRequest>) => {
  const { params, body } = res.locals.validated;
  await checkConflict(currentUser(req), params.id, body);
  res.status(204).end();
};
