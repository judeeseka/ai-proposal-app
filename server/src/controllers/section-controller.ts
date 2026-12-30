import type { Request } from "express";
import { currentUser } from "../middlewares/session-middleware.js";
import type { Validated } from "../middlewares/validate-middleware.js";
import { updateSection } from "../services/section-service.js";
import type { UpdateSectionRequest } from "../utils/validators.js";

export const patchSection = async (req: Request, res: Validated<UpdateSectionRequest>) => {
  const { params, body } = res.locals.validated;
  await updateSection(currentUser(req), params, body);
  res.status(204).end();
};
