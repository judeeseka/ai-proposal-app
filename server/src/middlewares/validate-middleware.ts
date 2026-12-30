import type { RequestHandler, Response } from "express";
import type { ZodType } from "zod";

/** The response type for a controller that runs after validate(). */
export type Validated<T> = Response<unknown, { validated: T }>;

export const validate =
  (schema: ZodType): RequestHandler =>
  async (req, res, next) => {
    res.locals.validated = await schema.parseAsync({
      body: req.body,
      params: req.params,
      query: req.query,
      idempotencyKey: req.get("idempotency-key"),
    });
    next();
  };
