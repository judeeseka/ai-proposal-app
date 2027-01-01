import express, { Router } from "express";
import { postApprover, postDecision, postResend, postSubmit } from "../controllers/approval-controller.js";
import { postGenerate } from "../controllers/generation-controller.js";
import { getMaterial, patchMaterial, postMaterial, postUpload, removeMaterial } from "../controllers/material-controller.js";
import { postNote, postNoteUpload } from "../controllers/note-controller.js";
import { getPdf, getProposalById, getProposals, patchIntake, patchTerm, postProposal, postVersion } from "../controllers/proposal-controller.js";
import { patchSection, postCheck, postChoice, postConflictCheck, postRegenerate } from "../controllers/section-controller.js";
import { postRevokeLink, postSend } from "../controllers/send-controller.js";
import { readFile } from "../middlewares/file-middleware.js";
import { limitGeneration, limitNotes, limitPdf, limitRegeneration } from "../middlewares/rate-limit-middleware.js";
import { requireUser } from "../middlewares/session-middleware.js";
import { validate } from "../middlewares/validate-middleware.js";
import {
  askApproverSchema,
  checkConflictSchema,
  checkWarningSchema,
  chooseTextSchema,
  createProposalSchema,
  decideApprovalSchema,
  decideMaterialSchema,
  generateSchema,
  getProposalSchema,
  idSchema,
  listProposalsSchema,
  materialSchema,
  pasteMaterialSchema,
  pasteNoteSchema,
  regenerateSectionSchema,
  sendProposalSchema,
  submitSchema,
  updateIntakeSchema,
  updateSectionSchema,
  updateTermSchema,
  uploadMaterialSchema,
  uploadNoteSchema,
} from "../utils/validators.js";

export const proposalRoutes = Router();

proposalRoutes.use(requireUser);
// Before the JSON parser, so the file arrives untouched.
proposalRoutes.post("/notes/upload", limitNotes, readFile, validate(uploadNoteSchema), postNoteUpload);
proposalRoutes.post("/:id/materials/upload", readFile, validate(uploadMaterialSchema), postUpload);
// Larger than elsewhere, for pasted material. Only signed-in users can send it.
proposalRoutes.use(express.json({ limit: "1mb" }));
proposalRoutes.get("/", validate(listProposalsSchema), getProposals);
proposalRoutes.post("/", validate(createProposalSchema), postProposal);
proposalRoutes.post("/notes", limitNotes, validate(pasteNoteSchema), postNote);
proposalRoutes.get("/:id", validate(getProposalSchema), getProposalById);
proposalRoutes.get("/:id/pdf", limitPdf, validate(getProposalSchema), getPdf);
proposalRoutes.patch("/:id/intake", validate(updateIntakeSchema), patchIntake);
proposalRoutes.patch("/:id/terms/:term", validate(updateTermSchema), patchTerm);
proposalRoutes.post("/:id/versions", validate(idSchema), postVersion);
proposalRoutes.post("/:id/submit", validate(submitSchema), postSubmit);
proposalRoutes.post("/:id/approver", validate(askApproverSchema), postApprover);
proposalRoutes.post("/:id/decision", validate(decideApprovalSchema), postDecision);
proposalRoutes.post("/:id/notifications/resend", validate(idSchema), postResend);
proposalRoutes.post("/:id/send", validate(sendProposalSchema), postSend);
proposalRoutes.post("/:id/link/revoke", validate(idSchema), postRevokeLink);
proposalRoutes.post("/:id/materials", validate(pasteMaterialSchema), postMaterial);
proposalRoutes.get("/:id/materials/:materialId", validate(materialSchema), getMaterial);
proposalRoutes.patch("/:id/materials/:materialId", validate(decideMaterialSchema), patchMaterial);
proposalRoutes.delete("/:id/materials/:materialId", validate(materialSchema), removeMaterial);
proposalRoutes.post("/:id/generate", limitGeneration, validate(generateSchema), postGenerate);
proposalRoutes.patch("/:id/sections/:kind", validate(updateSectionSchema), patchSection);
proposalRoutes.post(
  "/:id/sections/:kind/regenerate",
  limitRegeneration,
  validate(regenerateSectionSchema),
  postRegenerate,
);
proposalRoutes.post("/:id/sections/:kind/candidate", validate(chooseTextSchema), postChoice);
proposalRoutes.post("/:id/sections/:kind/check", validate(checkWarningSchema), postCheck);
proposalRoutes.post("/:id/conflicts/check", validate(checkConflictSchema), postConflictCheck);
