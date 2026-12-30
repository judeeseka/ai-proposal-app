"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import { ErrorMessage } from "@/components/ErrorMessage";
import { ApiError, api, toApiError } from "@/lib/api";

type LinkDetails = { name: string; email: string };

// The token follows the # so that it never reaches a server log.
const readToken = () => window.location.hash.slice(1);

export function SetPasswordForm() {
  const [details, setDetails] = useState<LinkDetails | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let current = true;
    api<LinkDetails>("/auth/token/check", { token: readToken() }).then(
      (result) => current && setDetails(result),
      (caught: unknown) => current && setError(toApiError(caught)),
    );
    return () => {
      current = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get("password") !== form.get("confirm")) {
      setError(new ApiError("mismatch", "The two passwords don't match."));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api("/auth/set-password", { token: readToken(), password: form.get("password") });
      setDone(true);
    } catch (caught) {
      setError(toApiError(caught));
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div role="status">
        <p>Your password is set.</p>
        <Link className="button primary" href="/login">
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <>
      <ErrorMessage error={error} />
      {!details && !error && <p role="status">Checking your link…</p>}
      {details && (
        <form method="post" onSubmit={submit}>
          <p>Hi {details.name}. Choose a password for your account.</p>
          <label>
            Email
            <input type="email" autoComplete="username" value={details.email} readOnly />
          </label>
          <label>
            New password
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={200}
              aria-describedby="password-hint"
              required
            />
          </label>
          <p className="hint" id="password-hint">
            At least 12 characters.
          </p>
          <label>
            Repeat new password
            <input name="confirm" type="password" autoComplete="new-password" required />
          </label>
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : "Set password"}
          </button>
        </form>
      )}
    </>
  );
}
