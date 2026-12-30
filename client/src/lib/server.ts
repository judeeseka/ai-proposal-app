import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { backend } from "./backend";
import type { CurrentUser } from "./types";

/** Calls Express from a server component with the visitor's cookie. Signed-out visitors go to sign-in. */
export async function serverApi<T>(path: string): Promise<T> {
  const cookie = (await cookies()).toString();
  const { url, key } = backend();
  const response = await fetch(`${url}${path}`, {
    headers: { cookie, "X-API-Key": key },
    cache: "no-store",
  });
  if (response.status === 401) redirect("/login");
  if (!response.ok) throw new Error(`GET ${path} failed with ${response.status}`);
  return response.json() as Promise<T>;
}

export const getCurrentUser = cache(async () => (await serverApi<{ user: CurrentUser }>("/auth/me")).user);
