import { ClipboardCheck, FileText, History, LayoutDashboard, type LucideIcon, Users } from "lucide-react";
import type { Role } from "@/types/user";

type NavItem = { href: string; label: string; icon: LucideIcon; role?: Role };

export const navItems: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/proposals", label: "Proposals", icon: FileText },
  { href: "/dashboard/approvals", label: "Approvals", icon: ClipboardCheck, role: "approver" },
  { href: "/dashboard/activity", label: "Activity", icon: History },
  { href: "/dashboard/users", label: "Users", icon: Users, role: "approver" },
];

/** Every page is under /dashboard, so Overview matches only itself. */
export const isActive = (item: NavItem, pathname: string) =>
  pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
