export type Role = "salesperson" | "approver";

export type CurrentUser = { id: string; name: string; email: string; role: Role };

export const roleNames: Record<Role, string> = { salesperson: "Salesperson", approver: "Approver" };
