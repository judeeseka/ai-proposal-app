import type { Request, Response } from "express";
import { currentUser } from "../middlewares/session-middleware.js";
import type { Validated } from "../middlewares/validate-middleware.js";
import {
  createResetLink,
  deactivateUser,
  inviteUser,
  listUsers,
  reactivateUser,
  resendInvite,
} from "../services/user-service.js";
import type { IdRequest, InviteUserRequest, ResendInviteRequest } from "../utils/validators.js";

export const getUsers = async (_req: Request, res: Response) => {
  res.json({ users: await listUsers() });
};

export const postUser = async (req: Request, res: Validated<InviteUserRequest>) => {
  const { body, idempotencyKey } = res.locals.validated;
  res.status(201).json(await inviteUser(currentUser(req), body, idempotencyKey));
};

export const postResendInvite = async (req: Request, res: Validated<ResendInviteRequest>) => {
  const { params, idempotencyKey } = res.locals.validated;
  res.json(await resendInvite(currentUser(req), params.id, idempotencyKey));
};

export const postResetLink = async (req: Request, res: Validated<IdRequest>) => {
  res.status(201).json(await createResetLink(currentUser(req), res.locals.validated.params.id));
};

export const postDeactivate = async (req: Request, res: Validated<IdRequest>) => {
  await deactivateUser(currentUser(req), res.locals.validated.params.id);
  res.status(204).end();
};

export const postReactivate = async (req: Request, res: Validated<IdRequest>) => {
  await reactivateUser(currentUser(req), res.locals.validated.params.id);
  res.status(204).end();
};
