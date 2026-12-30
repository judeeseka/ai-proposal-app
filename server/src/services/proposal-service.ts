import { desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { proposals, proposalVersions } from "../db/schema.js";
import { NotFoundError } from "../utils/errors/http-error.js";
import type { SessionUser } from "./auth-service.js";
import { canView } from "./proposal-policy.js";

/** Returns the proposal with its latest version. */
export async function getProposal(user: SessionUser, id: string) {
  const [proposal] = await db.select().from(proposals).where(eq(proposals.id, id));
  // The same answer for missing and forbidden, so IDs can't be probed.
  if (!proposal || !canView(user, proposal)) throw new NotFoundError();
  const [version] = await db
    .select()
    .from(proposalVersions)
    .where(eq(proposalVersions.proposalId, proposal.id))
    .orderBy(desc(proposalVersions.versionNumber))
    .limit(1);
  return { ...proposal, version: version ?? null };
}
