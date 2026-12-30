import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { toastError } from "@/lib/toast-error";
import {
  createProposal,
  decideMaterial,
  deleteMaterial,
  generateDraft,
  pasteMaterial,
  updateIntake,
  uploadMaterial,
} from "../api/client";
import { proposalQueries } from "../api/queries/proposals";
import type { IntakeForm } from "../utils";

/** Refreshes after success and failure: a refusal often means the page was out of date. */
function useRefreshProposals() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: proposalQueries.all() });
}

export function useCreateProposal() {
  return useMutation({ mutationFn: createProposal, onSettled: useRefreshProposals() });
}

export function useUpdateIntake(id: string) {
  return useMutation({
    mutationFn: (form: IntakeForm) => updateIntake(id, form),
    onSettled: useRefreshProposals(),
  });
}

export function usePasteMaterial(id: string) {
  return useMutation({
    mutationFn: (text: string) => pasteMaterial(id, text),
    onSuccess: () => toast.success("Text added."),
    onSettled: useRefreshProposals(),
  });
}

export function useUploadMaterial(id: string) {
  return useMutation({
    mutationFn: (file: File) => uploadMaterial(id, file),
    onSuccess: (_data, file) => toast.success(`${file.name} added.`),
    onSettled: useRefreshProposals(),
  });
}

export function useDecideMaterial(id: string) {
  return useMutation({
    mutationFn: ({ materialId, kept }: { materialId: string; kept: boolean }) => decideMaterial(id, materialId, kept),
    onError: toastError,
    onSettled: useRefreshProposals(),
  });
}

export function useDeleteMaterial(id: string) {
  return useMutation({
    mutationFn: (materialId: string) => deleteMaterial(id, materialId),
    onError: toastError,
    onSettled: useRefreshProposals(),
  });
}

export function useGenerateDraft(id: string) {
  return useMutation({
    mutationFn: (replace: boolean) => generateDraft(id, replace),
    onSettled: useRefreshProposals(),
  });
}
