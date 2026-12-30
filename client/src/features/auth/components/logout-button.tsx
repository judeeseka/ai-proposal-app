"use client";

import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLogout } from "../hooks/use-auth-mutations";

export function LogoutButton() {
  const logout = useLogout();
  const busy = logout.isPending || logout.isSuccess;
  return (
    <Button variant="ghost" className="justify-start px-2.5" onClick={() => logout.mutate()} disabled={busy}>
      <LogOut aria-hidden />
      {busy ? "Logging out…" : "Log out"}
    </Button>
  );
}
