import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toastError } from "@/lib/toast-error";
import { login, logout, setPassword } from "../api/client";

export function useLogin() {
  const router = useRouter();
  return useMutation({ mutationFn: login, onSuccess: () => router.replace("/dashboard/proposals") });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.clear();
      // A full load also clears signed-in pages that Next.js kept in memory.
      window.location.assign("/login");
    },
    onError: toastError,
  });
}

export const useSetPassword = () => useMutation({ mutationFn: setPassword });
