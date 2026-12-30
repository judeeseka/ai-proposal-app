"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { ErrorMessage } from "@/components/ErrorMessage";
import { type ApiError, api, toApiError } from "@/lib/api";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api("/auth/login", { email: form.get("email"), password: form.get("password") });
      router.replace("/");
      router.refresh();
    } catch (caught) {
      setError(toApiError(caught));
      setBusy(false);
    }
  }

  // method="post" keeps the password out of the address bar if the form is submitted before scripts load.
  return (
    <form method="post" onSubmit={submit}>
      <ErrorMessage error={error} />
      <label>
        Email
        <input name="email" type="email" autoComplete="username" required />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      <button className="primary" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
