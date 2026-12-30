import { type Request, Router } from "express";
import { z } from "zod";
import type { Db } from "../../db/client.js";
import { notFound } from "../../lib/errors.js";
import { currentUser } from "../../middleware/auth.js";
import { emailField } from "../auth/validation.js";
import type { Mailer } from "../email/mailer.js";
import {
  createResetLink,
  deactivateUser,
  inviteUser,
  listUsers,
  reactivateUser,
  resendInvite,
} from "./service.js";

const inviteBody = z.object({
  name: z
    .string({ error: "Enter a name." })
    .trim()
    .min(1, "Enter a name.")
    .max(120, "That name is too long.")
    .regex(/^\P{Cc}*$/u, "That name has characters we can't use."),
  email: emailField,
  role: z.enum(["salesperson", "approver"], { error: "Choose a role." }),
});

function userId(req: Request) {
  const id = z.uuid().safeParse(req.params.id);
  if (!id.success) throw notFound();
  return id.data;
}

/** Mount behind requireUser and requireRole("approver"). */
export function userRoutes(deps: { db: Db; mailer: Mailer; appUrl: string }) {
  const router = Router();

  router.get("/", async (_req, res) => {
    res.json({ users: await listUsers(deps.db) });
  });
  router.post("/", async (req, res) => {
    res.status(201).json(await inviteUser(deps, currentUser(req), inviteBody.parse(req.body)));
  });
  router.post("/:id/resend-invite", async (req, res) => {
    res.json(await resendInvite(deps, currentUser(req), userId(req)));
  });
  router.post("/:id/reset-link", async (req, res) => {
    res.status(201).json(await createResetLink(deps, currentUser(req), userId(req)));
  });
  router.post("/:id/deactivate", async (req, res) => {
    await deactivateUser(deps.db, currentUser(req), userId(req));
    res.status(204).end();
  });
  router.post("/:id/reactivate", async (req, res) => {
    await reactivateUser(deps.db, currentUser(req), userId(req));
    res.status(204).end();
  });

  return router;
}
