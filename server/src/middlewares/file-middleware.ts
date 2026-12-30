import express, { type RequestHandler } from "express";
import { PayloadTooLargeError } from "../utils/errors/http-error.js";
import { materialLimits } from "../utils/validators.js";

const readBody = express.raw({ type: () => true, limit: materialLimits.fileBytes });

/** Reads one file sent as the whole request body, whatever its content type. */
export const readFile: RequestHandler = (req, res, next) =>
  readBody(req, res, (error?: unknown) => {
    const tooLarge = (error as { status?: unknown } | undefined)?.status === 413;
    next(tooLarge ? new PayloadTooLargeError("Files can be up to 4 MB.") : error);
  });
