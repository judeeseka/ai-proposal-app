import { randomUUID } from "node:crypto";
import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { AppError, describeError } from "../utils/errors/app-error.js";
import {
  BadRequestError,
  ConflictError,
  InternalError,
  NotFoundError,
  PayloadTooLargeError,
  ServiceUnavailableError,
} from "../utils/errors/http-error.js";
import { logger } from "../utils/logger.js";
import { reportError } from "../utils/report-error.js";

export const unknownRoute: RequestHandler = () => {
  throw new NotFoundError();
};

function fromPostgres(code: unknown): AppError | undefined {
  if (typeof code !== "string") return undefined;
  if (code === "23505" || code === "23503") return new ConflictError();
  if (["23502", "23514", "22P02", "22001"].includes(code)) return new BadRequestError("Some of that information isn't valid.");
  if (["40001", "40P01", "53300"].includes(code) || /^08\w{3}$/.test(code)) return new ServiceUnavailableError();
  return undefined;
}

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) return new BadRequestError(error.issues[0]?.message);
  // Body parser errors carry their own 4xx status.
  const status = (error as { status?: unknown } | null)?.status;
  if (status === 413) return new PayloadTooLargeError();
  if (status === 400) return new BadRequestError("The request could not be read.");
  return fromPostgres(describeError(error).code) ?? new InternalError();
}

// Express recognises error handlers by their four parameters.
export const errorMiddleware: ErrorRequestHandler = (error, req, res, next) => {
  const appError = toAppError(error);
  const referenceId = appError.referenceId ?? randomUUID();
  const entry = {
    referenceId,
    method: req.method,
    path: req.path,
    status: appError.statusCode,
    code: appError.errorCode,
    userId: req.user?.id,
  };
  // Expected refusals need no stack trace. Anything translated from another error keeps its detail.
  if (error instanceof AppError || error instanceof ZodError) logger.warn(entry, "Request refused");
  else if (appError.statusCode < 500) logger.error({ ...entry, error: describeError(error) }, "Request failed");
  else reportError("Request failed", error, entry);

  if (res.headersSent) return next(error);
  res.status(appError.statusCode).json({ error: appError.message, referenceId });
};
