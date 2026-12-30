import "server-only";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import type { CurrentUser, Role } from "@/types/user";
import { backend } from "./backend";
import { RETURN_PATH_HEADER, signInPath } from "./return-path";

/** Loads the signed-in user from Express. Signed-out visitors go to sign-in, then back to this page. */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const cookie = (await cookies()).toString();
  const { url, key } = backend();
  const response = await fetch(`${url}/auth/me`, {
    headers: { cookie, "X-API-Key": key },
    cache: "no-store",
  });
  if (response.status === 401) redirect(signInPath((await headers()).get(RETURN_PATH_HEADER)));
  if (!response.ok) throw new Error(`Loading the current user failed with ${response.status}`);
  const { user } = (await response.json()) as { user: CurrentUser };
  return user;
});

/** Express enforces roles on every request. This only avoids showing a page that can't work. */
export async function requireRole(role: Role) {
  const user = await getCurrentUser();
  if (user.role !== role) notFound();
  return user;
}
