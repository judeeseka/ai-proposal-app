import express, { Router } from "express";
import { getProposalById, getProposals, patchIntake, postProposal } from "../controllers/proposal-controller.js";
import { requireUser } from "../middlewares/session-middleware.js";
import { validate } from "../middlewares/validate-middleware.js";
import { createProposalSchema, idSchema, listProposalsSchema, updateIntakeSchema } from "../utils/validators.js";

export const proposalRoutes = Router();

proposalRoutes.use(requireUser);
// Larger than elsewhere, for pasted material. Only signed-in users can send it.
proposalRoutes.use(express.json({ limit: "1mb" }));
proposalRoutes.get("/", validate(listProposalsSchema), getProposals);
proposalRoutes.post("/", validate(createProposalSchema), postProposal);
proposalRoutes.get("/:id", validate(idSchema), getProposalById);
proposalRoutes.patch("/:id/intake", validate(updateIntakeSchema), patchIntake);
