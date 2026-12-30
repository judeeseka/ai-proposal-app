import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { approvalQueries } from "@/features/approvals";
import { toastError } from "@/lib/toast-error";
import {
  chooseText,
  createProposal,
  createVersion,
  decideApproval,
  decideMaterial,
  deleteMaterial,
  generateDraft,
  pasteMaterial,
  regenerateSection,
  submitProposal,
  updateIntake,
  updateSection,
  uploadMaterial,
} from "../api/client";
import { proposalQueries } from "../api/queries/proposals";
import type { Decision, SectionKind } from "../types";
import { type IntakeForm, reportNotifications } from "../utils";

/** Refreshes after success and failure: a refusal often means the page was out of date. */
function useRefreshProposals() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: proposalQueries.all() });
}

/** Submissions and decisions also change what is waiting in the approvals queue. */
function useRefreshApprovals() {
  const queryClient = useQueryClient();
  const refreshProposals = useRefreshProposals();
  return () => Promise.all([refreshProposals(), queryClient.invalidateQueries({ queryKey: approvalQueries.all() })]);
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

export function useUpdateSection(id: string, kind: SectionKind) {
  return useMutation({
    mutationFn: ({ content, revision }: { content: string; revision: number }) =>
      updateSection(id, kind, content, revision),
    onSuccess: () => toast.success("Section saved."),
    onSettled: useRefreshProposals(),
  });
}

export function useRegenerateSection(id: string, kind: SectionKind) {
  return useMutation({
    mutationFn: (instruction: string) => regenerateSection(id, kind, instruction),
    onSettled: useRefreshProposals(),
  });
}

export function useChooseText(id: string, kind: SectionKind) {
  return useMutation({
    mutationFn: ({ choice, revision }: { choice: "keep" | "discard"; revision: number }) =>
      chooseText(id, kind, choice, revision),
    onError: toastError,
    onSettled: useRefreshProposals(),
  });
}

export function useSubmitProposal(id: string) {
  return useMutation({
    mutationFn: () => submitProposal(id),
    onSuccess: (notifications) => reportNotifications("Submitted for approval.", notifications),
    // The refresh can replace the panel, so a toast carries the reason.
    onError: toastError,
    onSettled: useRefreshApprovals(),
  });
}

export function useDecideApproval(id: string, approvalId: string) {
  return useMutation({
    mutationFn: (answer: { decision: Decision; comment: string }) => decideApproval(id, { approvalId, ...answer }),
    onSuccess: (notifications, { decision }) =>
      reportNotifications(decision === "approved" ? "Proposal approved." : "Returned for changes.", notifications),
    onError: toastError,
    onSettled: useRefreshApprovals(),
  });
}

export function useCreateVersion(id: string) {
  return useMutation({
    mutationFn: () => createVersion(id),
    onSuccess: ({ versionNumber }) => toast.success(`Version ${versionNumber} is ready to edit.`),
    onError: toastError,
    onSettled: useRefreshProposals(),
  });
}
