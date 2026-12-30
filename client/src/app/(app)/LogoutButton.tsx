"use client";

import { useState } from "react";
import { api, toApiError } from "@/lib/api";

export function LogoutButton() {
  const [label, setLabel] = useState("Log out");

  async function logout() {
    setLabel("Logging out…");
    try {
      await api("/auth/logout", {});
      // A full load clears any signed-in pages Next.js kept in memory.
      window.location.assign("/login");
    } catch (caught) {
      if (toApiError(caught).code !== "unauthenticated") setLabel("Log out failed. Try again");
    }
  }

  return (
    <button onClick={logout} aria-live="polite">
      {label}
    </button>
  );
}
