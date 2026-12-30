"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { ErrorMessage } from "@/components/ErrorMessage";
import { ApiError, api, toApiError } from "@/lib/api";
import { type Delivery, type ListedUser, roleNames } from "@/lib/types";

type Open = { type: "deactivate"; user: ListedUser } | { type: "reset"; user: ListedUser; url: string } | null;

const statusNames = { active: "Active", invited: "Invited", deactivated: "Deactivated" };
const inviteNotes = {
  pending: "Email not confirmed as sent. Resend it if it doesn't arrive.",
  sent: "Email sent",
  failed: "Email failed",
};

export function UserList({ users, currentUserId }: { users: ListedUser[]; currentUserId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState<Open>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setError(null);
    setMessage("");
    try {
      setMessage(await action());
    } catch (caught) {
      setError(toApiError(caught));
    } finally {
      setBusy(false);
      router.refresh();
    }
  }

  const resend = (user: ListedUser) =>
    run(async () => {
      const { delivery } = await api<{ delivery: Delivery }>(`/users/${user.id}/resend-invite`, {});
      if (delivery.status !== "sent") {
        throw new ApiError(
          "email_failed",
          delivery.error ?? "The email could not be sent.",
          delivery.errorRef ?? undefined,
        );
      }
      return `New invite sent to ${user.email}. Any earlier link no longer works.`;
    });

  const createReset = (user: ListedUser) =>
    run(async () => {
      const { url } = await api<{ url: string }>(`/users/${user.id}/reset-link`, {});
      setOpen({ type: "reset", user, url });
      return "";
    });

  const deactivate = (user: ListedUser) =>
    run(async () => {
      setOpen(null);
      await api(`/users/${user.id}/deactivate`, {});
      return `${user.name} is deactivated and signed out.`;
    });

  const reactivate = (user: ListedUser) =>
    run(async () => {
      await api(`/users/${user.id}/reactivate`, {});
      return `${user.name} is reactivated.`;
    });

  return (
    <section aria-labelledby="team-heading">
      <h2 id="team-heading">Team</h2>
      <ErrorMessage error={error} />
      <div role="status">{message && <p className="notice notice-ok">{message}</p>}</div>
      <ul className="users">
        {users.map((user) => (
          <li key={user.id}>
            <div className="who">
              <strong>{user.name}</strong>
              {user.id === currentUserId && <span className="muted"> (you)</span>}
              <div className="muted">{user.email}</div>
            </div>
            <div>{roleNames[user.role]}</div>
            <div>
              <span className={`status status-${user.status}`}>{statusNames[user.status]}</span>
              {user.invite && (
                <div className={user.invite.status === "failed" ? "note bad" : "note muted"}>
                  {inviteNotes[user.invite.status]}
                  {user.invite.status === "failed" && `: ${user.invite.error}`}
                  {user.invite.errorRef && <small>Reference: {user.invite.errorRef}</small>}
                </div>
              )}
            </div>
            <div className="actions">
              {user.status === "invited" && (
                <button disabled={busy} onClick={() => resend(user)} aria-label={`Resend invite to ${user.name}`}>
                  Resend invite
                </button>
              )}
              {user.status === "active" && (
                <button disabled={busy} onClick={() => createReset(user)} aria-label={`Reset link for ${user.name}`}>
                  Reset link
                </button>
              )}
              {user.status === "deactivated" && (
                <button disabled={busy} onClick={() => reactivate(user)} aria-label={`Reactivate ${user.name}`}>
                  Reactivate
                </button>
              )}
              {user.status !== "deactivated" && user.id !== currentUserId && (
                <button
                  disabled={busy}
                  onClick={() => setOpen({ type: "deactivate", user })}
                  aria-label={`Deactivate ${user.name}`}
                >
                  Deactivate
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {open?.type === "deactivate" && (
        <Dialog title={`Deactivate ${open.user.name}?`} onClose={() => setOpen(null)}>
          <p>They will be signed out immediately and any open links will stop working. Their proposals are kept.</p>
          <div className="actions">
            <button onClick={() => setOpen(null)}>Cancel</button>
            <button className="danger" onClick={() => deactivate(open.user)}>
              Deactivate
            </button>
          </div>
        </Dialog>
      )}
      {open?.type === "reset" && (
        <Dialog title={`Reset link for ${open.user.name}`} onClose={() => setOpen(null)}>
          <ResetLink url={open.url} />
          <div className="actions">
            <button onClick={() => setOpen(null)}>Done</button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

function ResetLink({ url }: { url: string }) {
  const [note, setNote] = useState("");
  return (
    <>
      <p>
        Share this privately with them only. Anyone with the link can set the password. It works once, expires in 1 hour
        and won&apos;t be shown again.
      </p>
      <label>
        Link
        <input readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
      </label>
      <button
        className="primary"
        onClick={() =>
          navigator.clipboard.writeText(url).then(
            () => setNote("Copied."),
            () => setNote("Copying was blocked. Select the link and copy it."),
          )
        }
      >
        Copy link
      </button>
      <p role="status">{note}</p>
    </>
  );
}
