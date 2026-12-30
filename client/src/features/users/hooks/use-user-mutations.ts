import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { toastError } from "@/lib/toast-error";
import { createResetLink, deactivateUser, inviteUser, reactivateUser, resendInvite } from "../api/client";
import { userQueries } from "../api/queries/users";
import type { User } from "../types";
import { type InviteForm, reportDelivery } from "../utils";

/** Refreshes the list after success and failure: a refusal often means the list was out of date. */
function useRefreshUsers() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: userQueries.all() });
}

export function useInviteUser() {
  const refresh = useRefreshUsers();
  const { keyFor, settle } = useIdempotencyKey();
  return useMutation({
    mutationFn: (form: InviteForm) => inviteUser(form, keyFor(JSON.stringify(form))),
    onSuccess: ({ delivery }, form) => reportDelivery(form.email, delivery),
    onSettled: (_data, error) => {
      settle(error);
      return refresh();
    },
  });
}

export function useResendInvite() {
  const refresh = useRefreshUsers();
  const { keyFor, settle } = useIdempotencyKey();
  return useMutation({
    mutationFn: (user: User) => resendInvite(user.id, keyFor(user.id)),
    onSuccess: ({ delivery }, user) => reportDelivery(user.email, delivery),
    onError: toastError,
    onSettled: (_data, error) => {
      settle(error);
      return refresh();
    },
  });
}

export function useCreateResetLink() {
  return useMutation({
    mutationFn: (user: User) => createResetLink(user.id),
    onError: toastError,
    onSettled: useRefreshUsers(),
  });
}

export function useDeactivateUser() {
  return useMutation({
    mutationFn: (user: User) => deactivateUser(user.id),
    onSuccess: (_data, user) => toast.success(`${user.name} is deactivated and signed out.`),
    onSettled: useRefreshUsers(),
  });
}

export function useReactivateUser() {
  return useMutation({
    mutationFn: (user: User) => reactivateUser(user.id),
    onSuccess: (_data, user) => toast.success(`${user.name} is reactivated.`),
    onError: toastError,
    onSettled: useRefreshUsers(),
  });
}
