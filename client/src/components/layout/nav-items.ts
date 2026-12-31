import { ClipboardCheck, FileText, History, type LucideIcon, Users } from "lucide-react";
import type { Role } from "@/types/user";

type NavItem = { href: string; label: string; icon: LucideIcon; role?: Role };

export const navItems: NavItem[] = [
  { href: "/dashboard/proposals", label: "Proposals", icon: FileText },
  { href: "/dashboard/approvals", label: "Approvals", icon: ClipboardCheck, role: "approver" },
  { href: "/dashboard/activity", label: "Activity", icon: History },
  { href: "/dashboard/users", label: "Users", icon: Users, role: "approver" },
];

export const isActive = (item: NavItem, pathname: string) =>
  pathname === item.href || pathname.startsWith(`${item.href}/`);
