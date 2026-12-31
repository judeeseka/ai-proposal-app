import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { LogoutButton } from "@/features/auth";
import { getCurrentUser } from "@/lib/server";
import { CurrentUserProvider } from "@/providers/current-user-provider";

/** Long enough for the API to wake up. */
export const maxDuration = 120;

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  return (
    <CurrentUserProvider user={user}>
      <AppShell account={<LogoutButton />}>{children}</AppShell>
    </CurrentUserProvider>
  );
}
