"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "@/components/common/logo";
import { RoleGate } from "@/components/rbac/role-gate";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useCurrentUser } from "@/providers/current-user-provider";
import { roleNames } from "@/types/user";
import { isActive, navItems } from "./nav-items";

type Props = { account: ReactNode; onNavigate?: () => void };

/** Shared by the fixed sidebar and the mobile drawer. */
export function SidebarContent({ account, onNavigate }: Props) {
  const pathname = usePathname();
  const user = useCurrentUser();

  return (
    <div className="flex min-h-full flex-col gap-6 px-3 py-5">
      <Link href="/dashboard/proposals" onClick={onNavigate} className="flex h-10 items-center rounded-control px-2">
        <Logo />
      </Link>
      <Button asChild>
        <Link href="/dashboard/proposals/new" onClick={onNavigate}>
          <Plus aria-hidden />
          New proposal
        </Link>
      </Button>
      <nav aria-label="Main" className="grid gap-1">
        {navItems.map((item) => {
          const active = isActive(item, pathname);
          const link = (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-10 items-center gap-2.5 rounded-control px-2.5 font-medium lg:h-9",
                active ? "bg-accent-soft text-accent-strong" : "text-ink-muted hover:bg-muted-surface",
              )}
            >
              <item.icon aria-hidden className="size-4" />
              {item.label}
            </Link>
          );
          return item.role ? (
            <RoleGate key={item.href} role={item.role}>
              {link}
            </RoleGate>
          ) : (
            link
          );
        })}
      </nav>
      <div className="mt-auto grid gap-2 border-t border-line pt-4">
        <div className="px-2.5">
          <p className="font-medium wrap-anywhere">{user.name}</p>
          <p className="text-xs text-ink-muted">{roleNames[user.role]}</p>
        </div>
        {account}
      </div>
    </div>
  );
}
