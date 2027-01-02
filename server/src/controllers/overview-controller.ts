import type { Request, Response } from "express";
import { currentUser } from "../middlewares/session-middleware.js";
import { getOverview as loadOverview } from "../services/overview-service.js";

export const getOverview = async (req: Request, res: Response) => {
  res.json(await loadOverview(currentUser(req)));
};
