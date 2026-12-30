import { randomUUID } from "node:crypto";
import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { AppError, logError, notFound } from "../lib/errors.js";

export const unknownRoute: RequestHandler = () => {
  throw notFound();
};

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) {
    return new AppError(
      400,
      "invalid_input",
      error.issues[0]?.message ?? "Check the form and try again.",
    );
  }
  // Body parser errors carry their own 4xx status.
  const status = (error as { status?: unknown } | null)?.status;
  if (status === 413)
    return new AppError(413, "too_large", "That request is too large.");
  if (status === 400)
    return new AppError(400, "invalid_input", "The request could not be read.");
  return new AppError(
    500,
    "internal_error",
    "Something went wrong. Please try again.",
  );
}

// Express recognises error handlers by their four parameters.
export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  const referenceId = randomUUID();
  const appError = toAppError(error);
  logError(referenceId, error, {
    method: req.method,
    path: req.path,
    status: appError.status,
    userId: req.user?.id,
  });
  if (res.headersSent) return next(error);
  res.status(appError.status).json({
    error: { code: appError.code, message: appError.message, referenceId },
  });
};
