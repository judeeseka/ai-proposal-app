import { and, count, eq, sql } from "drizzle-orm";
import { type Db, db } from "../db/index.js";
import { supportingFiles } from "../db/schema.js";
import { NotFoundError, UnprocessableEntityError } from "../utils/errors/http-error.js";
import { extractText } from "../utils/extract-text.js";
import { characters, requireLength } from "../utils/require-length.js";
import { materialLimits } from "../utils/validators.js";
import { logActivity } from "./activity-service.js";
import type { SessionUser } from "./auth-service.js";
import { findProposal, lockDraft, requireEditable, touchProposal } from "./proposal-service.js";

type NewMaterial = Pick<
  typeof supportingFiles.$inferInsert,
  "source" | "filename" | "mimeType" | "sizeBytes" | "extractedText"
>;

async function addMaterial(user: SessionUser, proposalId: string, material: NewMaterial) {
  const length = material.extractedText.length;
  requireLength(material.extractedText, "Each item");
  await changeMaterial(user, proposalId, "proposal.material_added", async (tx) => {
    const [existing] = await tx
      .select({ items: count(), total: sql<string>`coalesce(sum(length(${supportingFiles.extractedText})), 0)` })
      .from(supportingFiles)
      .where(eq(supportingFiles.proposalId, proposalId));
    if (existing!.items >= materialLimits.items) {
      throw new UnprocessableEntityError(`A proposal can have up to ${materialLimits.items} items.`, "too_many");
    }
    if (Number(existing!.total) + length > materialLimits.totalCharacters) {
      throw new UnprocessableEntityError(
        `Material can have up to ${characters(materialLimits.totalCharacters)} in total. Delete something first.`,
        "too_long",
      );
    }
    const [row] = await tx
      .insert(supportingFiles)
      .values({ ...material, proposalId })
      .returning({ id: supportingFiles.id });
    return row!.id;
  });
}

/** Locks the draft, makes one change and logs it. */
async function changeMaterial(
  user: SessionUser,
  proposalId: string,
  action: string,
  change: (tx: Db) => Promise<string | undefined>,
) {
  await db.transaction(async (tx) => {
    const version = await lockDraft(tx, user, proposalId);
    const materialId = await change(tx);
    if (!materialId) throw new NotFoundError();
    await touchProposal(tx, proposalId);
    await logActivity(tx, {
      actor: { type: "user", id: user.id },
      action,
      proposalId,
      versionId: version.id,
      details: { materialId },
    });
  });
}

export const pasteMaterial = (user: SessionUser, proposalId: string, text: string) =>
  addMaterial(user, proposalId, { source: "paste", sizeBytes: Buffer.byteLength(text), extractedText: text });

export async function uploadMaterial(user: SessionUser, proposalId: string, filename: string, data: Buffer) {
  // Checked before reading the file, so nobody else can make the server do that work.
  await requireEditable(user, proposalId);
  const { mimeType, text } = await extractText(filename, data);
  await addMaterial(user, proposalId, {
    source: "upload",
    filename,
    mimeType,
    sizeBytes: data.length,
    extractedText: text,
  });
}

const isItem = (proposalId: string, id: string) =>
  and(eq(supportingFiles.id, id), eq(supportingFiles.proposalId, proposalId));

/** The full text, for anyone who can open the proposal. */
export async function getMaterialText(user: SessionUser, proposalId: string, id: string) {
  await findProposal(db, user, proposalId);
  const [row] = await db.select({ text: supportingFiles.extractedText }).from(supportingFiles).where(isItem(proposalId, id));
  if (!row) throw new NotFoundError();
  return row;
}

export const decideMaterial = (user: SessionUser, proposalId: string, id: string, kept: boolean) =>
  changeMaterial(user, proposalId, kept ? "proposal.material_kept" : "proposal.material_removed", async (tx) => {
    const [row] = await tx
      .update(supportingFiles)
      .set({ kept })
      .where(isItem(proposalId, id))
      .returning({ id: supportingFiles.id });
    return row?.id;
  });

export const deleteMaterial = (user: SessionUser, proposalId: string, id: string) =>
  changeMaterial(user, proposalId, "proposal.material_deleted", async (tx) => {
    const [row] = await tx
      .delete(supportingFiles)
      .where(isItem(proposalId, id))
      .returning({ id: supportingFiles.id });
    return row?.id;
  });
