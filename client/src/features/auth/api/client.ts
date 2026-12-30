import { apiClient } from "@/lib/api-client";
import type { LoginResponse, PasswordLink } from "../types";
import type { LoginForm } from "../utils";

export const login = async (form: LoginForm) => (await apiClient.post<LoginResponse>("/auth/login", form)).data;

export const logout = async () => {
  await apiClient.post("/auth/logout", {});
};

export const checkPasswordLink = async (token: string) =>
  (await apiClient.post<PasswordLink>("/auth/token/check", { token })).data;

export const setPassword = async (input: { token: string; password: string }) => {
  await apiClient.post("/auth/set-password", input);
};
