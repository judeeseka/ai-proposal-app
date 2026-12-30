"use client";

import type { ReactNode } from "react";
import { useCurrentUser } from "@/providers/current-user-provider";
import type { Role } from "@/types/user";

/** Hides what someone can't use. It is not a security check: Express does that. */
export function RoleGate({ role, children }: { role: Role; children: ReactNode }) {
  return useCurrentUser().role === role ? children : null;
}
