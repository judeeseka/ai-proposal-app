import type { CurrentUser } from "@/types/user";

export type Delivery = { status: "pending" | "sent" | "failed"; error?: string | null; errorRef?: string | null };

export type User = CurrentUser & {
  status: "invited" | "active" | "deactivated";
  invite: (Delivery & { expiresAt: string }) | null;
};

export type InviteResponse = { userId: string; delivery: Delivery };

export type ResetLink = { url: string; expiresAt: string };
