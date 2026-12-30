import { apiClient } from "@/lib/api-client";
import type { InviteResponse, ResetLink, User } from "../types";
import type { InviteForm } from "../utils";

const keyed = (key: string) => ({ headers: { "Idempotency-Key": key } });

export const listUsers = async () => (await apiClient.get<{ users: User[] }>("/users")).data.users;

export const inviteUser = async (form: InviteForm, key: string) =>
  (await apiClient.post<InviteResponse>("/users", form, keyed(key))).data;

export const resendInvite = async (id: string, key: string) =>
  (await apiClient.post<InviteResponse>(`/users/${id}/resend-invite`, {}, keyed(key))).data;

export const createResetLink = async (id: string) =>
  (await apiClient.post<ResetLink>(`/users/${id}/reset-link`, {})).data;

export const deactivateUser = async (id: string) => {
  await apiClient.post(`/users/${id}/deactivate`, {});
};

export const reactivateUser = async (id: string) => {
  await apiClient.post(`/users/${id}/reactivate`, {});
};
