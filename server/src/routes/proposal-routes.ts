import express, { Router } from "express";
import { postGenerate } from "../controllers/generation-controller.js";
import { patchMaterial, postMaterial, postUpload, removeMaterial } from "../controllers/material-controller.js";
import { getProposalById, getProposals, patchIntake, postProposal } from "../controllers/proposal-controller.js";
import { patchSection } from "../controllers/section-controller.js";
import { readFile } from "../middlewares/file-middleware.js";
import { limitGeneration } from "../middlewares/rate-limit-middleware.js";
import { requireUser } from "../middlewares/session-middleware.js";
import { validate } from "../middlewares/validate-middleware.js";
import {
  createProposalSchema,
  decideMaterialSchema,
  generateSchema,
  idSchema,
  listProposalsSchema,
  materialSchema,
  pasteMaterialSchema,
  updateIntakeSchema,
  updateSectionSchema,
  uploadMaterialSchema,
} from "../utils/validators.js";

export const proposalRoutes = Router();

proposalRoutes.use(requireUser);
// Before the JSON parser, so the file arrives untouched.
proposalRoutes.post("/:id/materials/upload", readFile, validate(uploadMaterialSchema), postUpload);
// Larger than elsewhere, for pasted material. Only signed-in users can send it.
proposalRoutes.use(express.json({ limit: "1mb" }));
proposalRoutes.get("/", validate(listProposalsSchema), getProposals);
proposalRoutes.post("/", validate(createProposalSchema), postProposal);
proposalRoutes.get("/:id", validate(idSchema), getProposalById);
proposalRoutes.patch("/:id/intake", validate(updateIntakeSchema), patchIntake);
proposalRoutes.post("/:id/materials", validate(pasteMaterialSchema), postMaterial);
proposalRoutes.patch("/:id/materials/:materialId", validate(decideMaterialSchema), patchMaterial);
proposalRoutes.delete("/:id/materials/:materialId", validate(materialSchema), removeMaterial);
proposalRoutes.post("/:id/generate", limitGeneration, validate(generateSchema), postGenerate);
proposalRoutes.patch("/:id/sections/:kind", validate(updateSectionSchema), patchSection);
