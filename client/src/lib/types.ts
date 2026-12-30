export type Role = "salesperson" | "approver";

export type CurrentUser = { id: string; name: string; email: string; role: Role };

export type Delivery = { status: "pending" | "sent" | "failed"; error?: string | null; errorRef?: string | null };

export type ListedUser = CurrentUser & {
  status: "invited" | "active" | "deactivated";
  invite: (Delivery & { expiresAt: string }) | null;
};

export const roleNames: Record<Role, string> = { salesperson: "Salesperson", approver: "Approver" };
