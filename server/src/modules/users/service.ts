import { randomUUID } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client.js";
import { emailDeliveries, sessions, users, userTokens } from "../../db/schema.js";
import { AppError, logError, notFound } from "../../lib/errors.js";
import type { SessionUser } from "../../middleware/auth.js";
import { logActivity } from "../activity/log.js";
import { cancelOpenLinks, issueLink } from "../auth/links.js";
import { inviteEmail } from "../email/inviteEmail.js";
import { EmailError, type Mailer } from "../email/mailer.js";

type Deps = { db: Db; mailer: Mailer; appUrl: string };

const conflict = (code: string, message: string) => new AppError(409, code, message);

const publicColumns = {
  id: users.id,
  name: users.name,
  email: users.email,
  role: users.role,
  status: users.status,
  createdAt: users.createdAt,
};

async function lockUser(tx: Db, id: string) {
  const [user] = await tx.select().from(users).where(eq(users.id, id)).for("update");
  if (!user) throw notFound();
  return user;
}

export async function listUsers(db: Db) {
  const latest = db
    .selectDistinctOn([userTokens.userId], {
      userId: userTokens.userId,
      status: emailDeliveries.status,
      error: emailDeliveries.error,
      errorRef: emailDeliveries.errorRef,
      expiresAt: userTokens.expiresAt,
    })
    .from(emailDeliveries)
    .innerJoin(userTokens, eq(userTokens.id, emailDeliveries.userTokenId))
    .orderBy(userTokens.userId, desc(emailDeliveries.createdAt))
    .as("latest");
  const rows = await db
    .select({
      ...publicColumns,
      invite: {
        status: latest.status,
        error: latest.error,
        errorRef: latest.errorRef,
        expiresAt: latest.expiresAt,
      },
    })
    .from(users)
    .leftJoin(latest, eq(latest.userId, users.id))
    .orderBy(asc(users.name), asc(users.id));
  // Delivery only matters until the invite is accepted.
  return rows.map((row) => ({ ...row, invite: row.status === "invited" ? row.invite : null }));
}

type PreparedInvite = {
  user: { id: string; name: string; email: string };
  url: string;
  delivery: { id: string; idempotencyKey: string };
};

async function prepareInvite(
  tx: Db,
  user: PreparedInvite["user"],
  actor: SessionUser,
  appUrl: string,
): Promise<PreparedInvite> {
  const { tokenId, url } = await issueLink(tx, {
    userId: user.id,
    purpose: "invite",
    createdBy: actor.id,
    appUrl,
  });
  const [delivery] = await tx
    .insert(emailDeliveries)
    .values({ kind: "invite", userTokenId: tokenId, recipient: user.email })
    .returning({ id: emailDeliveries.id, idempotencyKey: emailDeliveries.idempotencyKey });
  return { user, url, delivery: delivery! };
}

/** Runs after the invite is committed. A failed send is recorded and returned, not thrown. */
async function deliverInvite({ db, mailer }: Deps, actor: SessionUser, invite: PreparedInvite) {
  let result: { status: "sent"; providerRef: string | null } | { status: "failed"; error: string; errorRef: string };
  try {
    const { providerRef } = await mailer.send({
      to: { name: invite.user.name, address: invite.user.email },
      ...inviteEmail({ name: invite.user.name, invitedBy: actor.name, url: invite.url }),
      idempotencyKey: invite.delivery.idempotencyKey,
    });
    result = { status: "sent", providerRef };
  } catch (error) {
    const errorRef = randomUUID();
    logError(errorRef, error, { action: "user.invite_email", targetUserId: invite.user.id });
    const message = error instanceof EmailError ? error.message : "The email could not be sent.";
    result = { status: "failed", error: message, errorRef };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(emailDeliveries)
      .set({ ...result, sentAt: result.status === "sent" ? new Date() : null })
      .where(eq(emailDeliveries.id, invite.delivery.id));
    await logActivity(tx, {
      actor: { type: "user", id: actor.id },
      action: "user.invite_email",
      outcome: result.status === "sent" ? "success" : "failure",
      targetUserId: invite.user.id,
      errorRef: result.status === "failed" ? result.errorRef : undefined,
    });
  });
  return result.status === "sent"
    ? { status: result.status }
    : { status: result.status, error: result.error, errorRef: result.errorRef };
}

export async function inviteUser(
  deps: Deps,
  actor: SessionUser,
  input: { name: string; email: string; role: SessionUser["role"] },
) {
  const invite = await deps.db.transaction(async (tx) => {
    const [user] = await tx.insert(users).values(input).onConflictDoNothing().returning(publicColumns);
    if (!user) throw conflict("email_taken", "Someone with that email address already has an account.");
    await logActivity(tx, {
      actor: { type: "user", id: actor.id },
      action: "user.invited",
      targetUserId: user.id,
      details: { role: input.role },
    });
    return prepareInvite(tx, user, actor, deps.appUrl);
  });
  return { userId: invite.user.id, delivery: await deliverInvite(deps, actor, invite) };
}

export async function resendInvite(deps: Deps, actor: SessionUser, userId: string) {
  const invite = await deps.db.transaction(async (tx) => {
    const user = await lockUser(tx, userId);
    if (user.status !== "invited") {
      throw conflict("not_invited", "This person doesn't have a pending invite.");
    }
    await logActivity(tx, {
      actor: { type: "user", id: actor.id },
      action: "user.invite_reissued",
      targetUserId: userId,
    });
    return prepareInvite(tx, user, actor, deps.appUrl);
  });
  return { userId, delivery: await deliverInvite(deps, actor, invite) };
}

export async function createResetLink({ db, appUrl }: Deps, actor: SessionUser, userId: string) {
  return db.transaction(async (tx) => {
    const user = await lockUser(tx, userId);
    if (user.status !== "active") {
      throw conflict("not_active", "Only active users can reset a password.");
    }
    const { url, expiresAt } = await issueLink(tx, {
      userId,
      purpose: "password_reset",
      createdBy: actor.id,
      appUrl,
    });
    await logActivity(tx, {
      actor: { type: "user", id: actor.id },
      action: "user.reset_link_created",
      targetUserId: userId,
    });
    return { url, expiresAt };
  });
}

export async function deactivateUser(db: Db, actor: SessionUser, userId: string) {
  if (actor.id === userId) throw conflict("own_account", "You can't deactivate your own account.");
  await db.transaction(async (tx) => {
    // Locking every active approver stops two of them deactivating each other at once.
    const approvers = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, "approver"), eq(users.status, "active")))
      .orderBy(asc(users.id))
      .for("update");
    const user = await lockUser(tx, userId);
    if (user.status === "deactivated") throw conflict("already_deactivated", "This person is already deactivated.");
    if (approvers.length <= 1 && approvers[0]?.id === userId) {
      throw conflict("last_approver", "At least one approver must stay active.");
    }
    await tx.update(users).set({ status: "deactivated" }).where(eq(users.id, userId));
    await tx.delete(sessions).where(eq(sessions.userId, userId));
    await cancelOpenLinks(tx, userId);
    await logActivity(tx, {
      actor: { type: "user", id: actor.id },
      action: "user.deactivated",
      targetUserId: userId,
    });
  });
}

/** Someone who never set a password returns to invited and needs a new invite. */
export async function reactivateUser(db: Db, actor: SessionUser, userId: string) {
  await db.transaction(async (tx) => {
    const user = await lockUser(tx, userId);
    if (user.status !== "deactivated") throw conflict("not_deactivated", "This person isn't deactivated.");
    await tx
      .update(users)
      .set({ status: user.passwordHash ? "active" : "invited" })
      .where(eq(users.id, userId));
    await logActivity(tx, {
      actor: { type: "user", id: actor.id },
      action: "user.reactivated",
      targetUserId: userId,
    });
  });
}
