import { eq, sql } from "drizzle-orm";
import { logActivity } from "../modules/activity/log.js";
import { issueLink } from "../modules/auth/links.js";
import type { Db } from "./client.js";
import { users } from "./schema.js";

type Input = { name: string; email: string; appUrl: string; reset: boolean };

/** Returns a one-time link, or null when the account exists and no reset was requested. */
export async function seedApprover(
  db: Db,
  { name, email, appUrl, reset }: Input,
) {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(users)
      .where(eq(sql`lower(${users.email})`, email.toLowerCase()))
      .for("update");

    if (existing) {
      if (!reset) return null;
      if (existing.role !== "approver" || existing.status === "deactivated") {
        throw new Error(
          "Only an invited or active approver can be reset from here.",
        );
      }
    } else {
      const [approver] = await tx
        .select()
        .from(users)
        .where(eq(users.role, "approver"))
        .limit(1);
      if (approver)
        throw new Error(
          "An approver already exists. Invite others from the users page.",
        );
    }

    const user =
      existing ??
      (
        await tx
          .insert(users)
          .values({ name, email: email.toLowerCase(), role: "approver" })
          .returning()
      )[0]!;
    const { url } = await issueLink(tx, {
      userId: user.id,
      purpose: user.status === "active" ? "password_reset" : "invite",
      createdBy: null,
      appUrl,
    });
    await logActivity(tx, {
      actor: { type: "system" },
      action: existing ? "user.reset_link_created" : "user.seeded",
      targetUserId: user.id,
    });
    return url;
  });
}
