import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { Db } from "../../db/client.js";
import { sessions, users, userTokens } from "../../db/schema.js";
import { AppError } from "../../lib/errors.js";
import { hashPassword, verifyPassword } from "../../lib/passwords.js";
import { createToken, hashToken } from "../../lib/tokens.js";
import { logActivity } from "../activity/log.js";

export const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

const badCredentials = () =>
  new AppError(401, "bad_credentials", "That email and password don't match an active account.");
const badLink = () =>
  new AppError(400, "link_invalid", "This link has expired or was already used. Ask an approver for a new one.");

export async function login(db: Db, email: string, password: string) {
  const [found] = await db.select().from(users).where(eq(sql`lower(${users.email})`, email));
  const passwordOk = await verifyPassword(found?.passwordHash, password);

  const session = await db.transaction(async (tx) => {
    if (!found) return null;
    // Lock and re-check, so signing in can't race a deactivation or password change.
    const [user] = await tx.select().from(users).where(eq(users.id, found.id)).for("update");
    const allowed = passwordOk && user?.status === "active" && user.passwordHash === found.passwordHash;
    if (!user || !allowed) {
      await logActivity(tx, {
        actor: { type: "system" },
        action: "auth.login",
        outcome: "failure",
        targetUserId: found.id,
      });
      return null;
    }
    const { token, tokenHash } = createToken();
    await tx
      .insert(sessions)
      .values({ userId: user.id, tokenHash, expiresAt: new Date(Date.now() + SESSION_MS) });
    await logActivity(tx, { actor: { type: "user", id: user.id }, action: "auth.login" });
    return { token, user: { id: user.id, name: user.name, email: user.email, role: user.role } };
  });

  // Thrown after the transaction so the failed attempt stays logged.
  if (!session) throw badCredentials();
  return session;
}

export async function logout(db: Db, userId: string, token: string) {
  await db.transaction(async (tx) => {
    await tx.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
    await logActivity(tx, { actor: { type: "user", id: userId }, action: "auth.logout" });
  });
}

const usable = (token: string) =>
  and(
    eq(userTokens.tokenHash, hashToken(token)),
    isNull(userTokens.usedAt),
    isNull(userTokens.revokedAt),
    gt(userTokens.expiresAt, new Date()),
  );

export async function checkLink(db: Db, token: string) {
  const [link] = await db
    .select({ userId: users.id, name: users.name, email: users.email, purpose: userTokens.purpose })
    .from(userTokens)
    .innerJoin(users, eq(users.id, userTokens.userId))
    .where(usable(token));
  if (!link) throw badLink();
  return link;
}

export async function setPassword(db: Db, token: string, password: string) {
  const { userId } = await checkLink(db, token);
  const passwordHash = await hashPassword(password);

  await db.transaction(async (tx) => {
    // Always lock the user before their tokens; issuing and cancelling links use the same order.
    const [user] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
    const [link] = await tx
      .update(userTokens)
      .set({ usedAt: new Date() })
      .where(usable(token))
      .returning({ purpose: userTokens.purpose });
    const expected = link?.purpose === "invite" ? "invited" : "active";
    if (!link || user?.status !== expected) throw badLink();

    await tx.update(users).set({ passwordHash, status: "active" }).where(eq(users.id, userId));
    await tx.delete(sessions).where(eq(sessions.userId, userId));
    await logActivity(tx, {
      actor: { type: "user", id: userId },
      action: link.purpose === "invite" ? "user.invite_accepted" : "user.password_reset",
      targetUserId: userId,
    });
  });
}
