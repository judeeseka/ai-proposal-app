import { timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";
import { env } from "../config/env.js";
import { ForbiddenError } from "../utils/errors/http-error.js";

const expected = Buffer.from(env.API_KEY);

/** Answers 403, not 401, so a wrong key shows up as a fault and isn't mistaken for a signed-out visitor. */
export const requireApiKey: RequestHandler = (req, _res, next) => {
  const supplied = Buffer.from(req.get("x-api-key") ?? "");
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    throw new ForbiddenError("This service only accepts requests from the app.", "bad_api_key");
  }
  next();
};
