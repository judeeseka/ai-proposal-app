import { and, eq, isNull } from "drizzle-orm";
import { env } from "../config/env.js";
import type { Db } from "../db/index.js";
import { userTokens } from "../db/schema.js";
import { createToken } from "../utils/tokens.js";

const HOUR = 60 * 60 * 1000;
const lifetime = { invite: 7 * 24 * HOUR, password_reset: HOUR };
/** Pages in the client app. */
const page = { invite: "accept-invite", password_reset: "reset-password" };

export async function cancelOpenLinks(tx: Db, userId: string) {
  await tx
    .update(userTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(userTokens.userId, userId), isNull(userTokens.usedAt), isNull(userTokens.revokedAt)));
}

/** Call inside a transaction that has locked the user. Cancels any earlier link. */
export async function issueLink(
  tx: Db,
  input: { userId: string; purpose: keyof typeof lifetime; createdBy: string | null },
) {
  await cancelOpenLinks(tx, input.userId);
  const { token, tokenHash } = createToken();
  const expiresAt = new Date(Date.now() + lifetime[input.purpose]);
  const [row] = await tx
    .insert(userTokens)
    .values({
      userId: input.userId,
      purpose: input.purpose,
      createdBy: input.createdBy,
      tokenHash,
      expiresAt,
    })
    .returning({ id: userTokens.id });
  // Browsers don't send the part after #, which keeps the token out of server logs.
  return { tokenId: row!.id, url: `${env.APP_URL}/${page[input.purpose]}#${token}`, expiresAt };
}
