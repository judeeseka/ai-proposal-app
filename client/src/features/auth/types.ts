import type { CurrentUser } from "@/types/user";

export type LoginResponse = { user: CurrentUser };

export type PasswordLink = { name: string; email: string; purpose: "invite" | "password_reset" };
