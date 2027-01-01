import type { Request } from "express";
import { currentUser } from "../middlewares/session-middleware.js";
import type { Validated } from "../middlewares/validate-middleware.js";
import { decideMaterial, deleteMaterial, getMaterialText, pasteMaterial, uploadMaterial } from "../services/material-service.js";
import type {
  DecideMaterialRequest,
  MaterialRequest,
  PasteMaterialRequest,
  UploadMaterialRequest,
} from "../utils/validators.js";

export const postMaterial = async (req: Request, res: Validated<PasteMaterialRequest>) => {
  const { params, body } = res.locals.validated;
  await pasteMaterial(currentUser(req), params.id, body.text);
  res.status(201).json({});
};

export const postUpload = async (req: Request, res: Validated<UploadMaterialRequest>) => {
  const { params, query, body } = res.locals.validated;
  await uploadMaterial(currentUser(req), params.id, query.filename, body);
  res.status(201).json({});
};

export const getMaterial = async (req: Request, res: Validated<MaterialRequest>) => {
  const { params } = res.locals.validated;
  res.json(await getMaterialText(currentUser(req), params.id, params.materialId));
};

export const patchMaterial = async (req: Request, res: Validated<DecideMaterialRequest>) => {
  const { params, body } = res.locals.validated;
  await decideMaterial(currentUser(req), params.id, params.materialId, body.kept);
  res.status(204).end();
};

export const removeMaterial = async (req: Request, res: Validated<MaterialRequest>) => {
  const { params } = res.locals.validated;
  await deleteMaterial(currentUser(req), params.id, params.materialId);
  res.status(204).end();
};
