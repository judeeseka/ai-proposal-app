import { desc, eq } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import type { Db } from "../../db/client.js";
import { proposals, proposalVersions } from "../../db/schema.js";
import { notFound } from "../../lib/errors.js";
import { currentUser } from "../../middleware/auth.js";
import { canView } from "./policy.js";

/** Mount behind requireUser. */
export function proposalRoutes(db: Db) {
  const router = Router();

  router.get("/:id", async (req, res) => {
    const id = z.uuid().safeParse(req.params.id);
    if (!id.success) throw notFound();
    const [proposal] = await db.select().from(proposals).where(eq(proposals.id, id.data));
    // The same answer for missing and forbidden, so IDs can't be probed.
    if (!proposal || !canView(currentUser(req), proposal)) throw notFound();
    const [version] = await db
      .select()
      .from(proposalVersions)
      .where(eq(proposalVersions.proposalId, proposal.id))
      .orderBy(desc(proposalVersions.versionNumber))
      .limit(1);
    res.json({ proposal: { ...proposal, version: version ?? null } });
  });

  return router;
}
