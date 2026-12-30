import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { SESSION_MS } from "../config/session-cookie.js";
import { db } from "../db/index.js";
import { sessions, users, userTokens } from "../db/schema.js";
import { BadRequestError, UnauthorizedError } from "../utils/errors/http-error.js";
import { hashPassword, verifyPassword } from "../utils/passwords.js";
import { createToken, hashToken } from "../utils/tokens.js";
import { logActivity } from "./activity-service.js";

export type SessionUser = { id: string; name: string; email: string; role: "salesperson" | "approver" };

const badCredentials = () =>
  new UnauthorizedError("That email and password don't match an active account.", "bad_credentials");
const badLink = () =>
  new BadRequestError("This link has expired or was already used. Ask an approver for a new one.", "link_invalid");

export async function login(email: string, password: string) {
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

/** Only active users with a current session are returned. */
export async function findSessionUser(token: string): Promise<SessionUser | undefined> {
  const [user] = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        gt(sessions.expiresAt, new Date()),
        eq(users.status, "active"),
      ),
    );
  return user;
}

export async function logout(userId: string, token: string) {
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

export async function checkLink(token: string) {
  const [link] = await db
    .select({ userId: users.id, name: users.name, email: users.email, purpose: userTokens.purpose })
    .from(userTokens)
    .innerJoin(users, eq(users.id, userTokens.userId))
    .where(usable(token));
  if (!link) throw badLink();
  return link;
}

export async function setPassword(token: string, password: string) {
  const { userId } = await checkLink(token);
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
