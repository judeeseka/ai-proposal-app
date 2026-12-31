import type { Request } from "express";
import { currentUser } from "../middlewares/session-middleware.js";
import type { Validated } from "../middlewares/validate-middleware.js";
import { listActivity } from "../services/activity-queries.js";
import type { ListActivityRequest } from "../utils/validators.js";

export const getActivity = async (req: Request, res: Validated<ListActivityRequest>) => {
  res.json(await listActivity(currentUser(req), res.locals.validated.query));
};
