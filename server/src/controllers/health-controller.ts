import type { Request, Response } from "express";
import { verifyDbConnection } from "../db/index.js";

export const getHealth = async (_req: Request, res: Response) => {
  await verifyDbConnection();
  res.json({ status: "ok" });
};
