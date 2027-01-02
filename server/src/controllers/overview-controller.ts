import type { Request, Response } from "express";
import { currentUser } from "../middlewares/session-middleware.js";
import type { Validated } from "../middlewares/validate-middleware.js";
import { getOverview as loadOverview, measurePerformance } from "../services/overview-service.js";
import type { GetPerformanceRequest } from "../utils/validators.js";

export const getOverview = async (req: Request, res: Response) => {
  res.json(await loadOverview(currentUser(req)));
};

export const getPerformance = async (req: Request, res: Validated<GetPerformanceRequest>) => {
  res.json(await measurePerformance(currentUser(req), res.locals.validated.query.period));
};
