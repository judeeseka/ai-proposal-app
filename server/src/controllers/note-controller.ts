import type { Request } from "express";
import { currentUser } from "../middlewares/session-middleware.js";
import type { Validated } from "../middlewares/validate-middleware.js";
import { readNote, readNoteFile } from "../services/note-service.js";
import type { PasteNoteRequest, UploadNoteRequest } from "../utils/validators.js";

/** Both answer with what the note says. Nothing is saved until the salesperson creates the proposal. */
export const postNote = async (req: Request, res: Validated<PasteNoteRequest>) => {
  res.json({ intake: await readNote(currentUser(req), res.locals.validated.body.text) });
};

export const postNoteUpload = async (req: Request, res: Validated<UploadNoteRequest>) => {
  const { query, body } = res.locals.validated;
  res.json({ intake: await readNoteFile(currentUser(req), query.filename, body) });
};
