import { randomUUID } from "node:crypto";
import { ClaudeError, noteClaude } from "../config/claude.js";
import { db } from "../db/index.js";
import { describeError } from "../utils/errors/app-error.js";
import { ClaudeFailedError, UnprocessableEntityError } from "../utils/errors/http-error.js";
import { extractText } from "../utils/extract-text.js";
import { logger } from "../utils/logger.js";
import { requireLength } from "../utils/require-length.js";
import { type Intake, intakeSchema } from "../utils/validators.js";
import { logActivity } from "./activity-service.js";
import type { SessionUser } from "./auth-service.js";
import { askClaude } from "./claude-service.js";
import { recordCall } from "./generation-log.js";
import { isSupported } from "./note-checks.js";
import { notePrompt, noteSchema } from "./note-prompts.js";

/** Covers the retry too. Someone is waiting, and the proxy gives up after two minutes. */
const TIMEOUT_MS = 60_000;

type Field = keyof Intake;
const fields = Object.keys(intakeSchema.shape) as Field[];

/** Each field is judged alone, so one that can't be used doesn't cost the others. */
function clean(answer: Record<Field, string>, note: string) {
  const entries = fields.map((field) => {
    const parsed = intakeSchema.shape[field].safeParse(answer[field]);
    const value = parsed.success ? parsed.data : null;
    return [field, value && isSupported(field, value, note) ? value : null];
  });
  return Object.fromEntries(entries) as Record<Field, string | null>;
}

/** Turns a call note into intake values. The note itself is never stored or logged (FR-5c). */
export async function readNote(user: SessionUser, note: string) {
  requireLength(note, "A note");
  const errorRef = randomUUID();
  const entry = { actor: { type: "user", id: user.id }, action: "proposal.note_read" } as const;
  let answer;
  try {
    answer = await askClaude(noteClaude, {
      ...notePrompt(note),
      schema: noteSchema,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      onCall: (call) => recordCall({ userId: user.id, kind: "intake_note", model: noteClaude.model }, errorRef, call),
    });
  } catch (error) {
    if (!(error instanceof ClaudeError)) throw error;
    logger.error({ referenceId: errorRef, error: describeError(error.cause ?? error) }, "Call note could not be read");
    try {
      await logActivity(db, { ...entry, outcome: "failure", errorRef });
    } catch (logError) {
      // The user still gets the reference that leads to the first failure.
      logger.error({ referenceId: errorRef, error: describeError(logError) }, "Call note failure could not be saved");
    }
    throw new ClaudeFailedError(error.message, errorRef);
  }

  if (answer.kind === "not_a_note") {
    throw new UnprocessableEntityError("This doesn't look like a call note. Use one about a client's project.", "not_a_note");
  }
  if (answer.kind === "several_clients") {
    throw new UnprocessableEntityError("This covers more than one client. Use a note about one.", "several_clients");
  }
  const intake = clean(answer, note);
  if (Object.values(intake).every((value) => value === null)) {
    throw new UnprocessableEntityError("We found no intake details in that note.", "empty_note");
  }
  await logActivity(db, entry);
  return intake;
}

export async function readNoteFile(user: SessionUser, filename: string, data: Buffer) {
  return readNote(user, (await extractText(filename, data)).text);
}
