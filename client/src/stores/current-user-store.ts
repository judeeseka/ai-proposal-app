import { createStore } from "zustand";
import type { CurrentUser } from "@/types/user";

/** Created once per provider. A shared store on the server could show one person's details to another. */
export const createCurrentUserStore = (user: CurrentUser) => createStore<{ user: CurrentUser }>(() => ({ user }));
