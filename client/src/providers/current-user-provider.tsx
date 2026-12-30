"use client";

import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { useStore } from "zustand";
import { createCurrentUserStore } from "@/stores/current-user-store";
import type { CurrentUser } from "@/types/user";

const CurrentUserContext = createContext<ReturnType<typeof createCurrentUserStore> | null>(null);

export function CurrentUserProvider({ user, children }: { user: CurrentUser; children: ReactNode }) {
  const [store] = useState(() => createCurrentUserStore(user));
  // Picks up a changed name or role when the server renders the layout again.
  useEffect(() => store.setState({ user }), [store, user]);
  return <CurrentUserContext value={store}>{children}</CurrentUserContext>;
}

export function useCurrentUser() {
  const store = useContext(CurrentUserContext);
  if (!store) throw new Error("useCurrentUser needs a CurrentUserProvider above it");
  return useStore(store, (state) => state.user);
}
