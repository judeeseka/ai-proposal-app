import { asc, eq, sql } from "drizzle-orm";
import type { Db } from "../db/index.js";
import { supportingFiles } from "../db/schema.js";

/** Material as the page shows it: a preview instead of the full text. */
export const listMaterials = (tx: Db, proposalId: string) =>
  tx
    .select({
      id: supportingFiles.id,
      source: supportingFiles.source,
      filename: supportingFiles.filename,
      preview: sql<string>`left(${supportingFiles.extractedText}, 160)`,
      characters: sql<number>`length(${supportingFiles.extractedText})`,
      relevance: supportingFiles.relevance,
      relevanceReason: supportingFiles.relevanceReason,
      otherClients: supportingFiles.otherClients,
      kept: supportingFiles.kept,
    })
    .from(supportingFiles)
    .where(eq(supportingFiles.proposalId, proposalId))
    .orderBy(asc(supportingFiles.createdAt), asc(supportingFiles.id));

/** Material in full, in the order Claude is given it. */
export const loadMaterials = (tx: Db, proposalId: string) =>
  tx
    .select()
    .from(supportingFiles)
    .where(eq(supportingFiles.proposalId, proposalId))
    .orderBy(asc(supportingFiles.createdAt), asc(supportingFiles.id));

type Judged = Pick<typeof supportingFiles.$inferSelect, "relevance" | "otherClients" | "kept">;

/** Related material is used without asking, unless it names another client. */
export const isUsed = (item: Judged) =>
  item.kept ?? (item.relevance === "related" && !item.otherClients?.length);

/** Flagged by the relevance check, and nobody has kept or removed it yet (FR-5b). */
export const needsDecision = (item: Judged) => item.kept === null && item.relevance !== null && !isUsed(item);
