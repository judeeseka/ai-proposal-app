"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { ErrorMessage } from "@/components/ErrorMessage";
import { ApiError, api, toApiError } from "@/lib/api";
import type { Delivery } from "@/lib/types";

export function InviteForm() {
  const router = useRouter();
  const [error, setError] = useState<ApiError | null>(null);
  const [sentTo, setSentTo] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    setBusy(true);
    setError(null);
    setSentTo("");
    try {
      const { delivery } = await api<{ delivery: Delivery }>("/users", Object.fromEntries(form));
      element.reset();
      if (delivery.status === "sent") setSentTo(String(form.get("email")));
      else {
        setError(
          new ApiError(
            "email_failed",
            `The account was created, but the invite email failed. ${delivery.error} You can resend it from the list below.`,
            delivery.errorRef ?? undefined,
          ),
        );
      }
      router.refresh();
    } catch (caught) {
      setError(toApiError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="invite-heading">
      <h2 id="invite-heading">Invite someone</h2>
      <ErrorMessage error={error} />
      <div role="status">{sentTo && <p className="notice notice-ok">Invite sent to {sentTo}.</p>}</div>
      <form method="post" className="inline-form" onSubmit={submit}>
        <label>
          Name
          <input name="name" autoComplete="off" maxLength={120} required />
        </label>
        <label>
          Email
          <input name="email" type="email" autoComplete="off" required />
        </label>
        <label>
          Role
          <select name="role" defaultValue="salesperson">
            <option value="salesperson">Salesperson</option>
            <option value="approver">Approver</option>
          </select>
        </label>
        <button className="primary" disabled={busy}>
          {busy ? "Sending…" : "Send invite"}
        </button>
      </form>
    </section>
  );
}
