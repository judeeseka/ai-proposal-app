import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { approvalQueries } from "@/features/approvals";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { downloadPdf } from "@/lib/download-pdf";
import { toastError } from "@/lib/toast-error";
import {
  askApprover,
  checkConflict,
  checkWarning,
  chooseText,
  createProposal,
  createVersion,
  decideApproval,
  decideMaterial,
  deleteMaterial,
  endLink,
  generateDraft,
  getProposalPdf,
  pasteMaterial,
  readNote,
  regenerateSection,
  resendEmails,
  sendProposal,
  submitProposal,
  updateIntake,
  updateSection,
  updateTerm,
  uploadMaterial,
} from "../api/client";
import { proposalQueries } from "../api/queries/proposals";
import type { Approver, Conflict, Decision, Proposal, SectionKind, Term } from "../types";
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

/** Changes nothing on the server, so there is nothing to refresh. */
export function useReadNote() {
  return useMutation({ mutationFn: readNote });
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

export function useUpdateTerm(id: string, term: Term) {
  return useMutation({
    mutationFn: (body: { content: string; previous: string | null }) => updateTerm(id, term, body),
    onSuccess: () => toast.success("Section saved. The intake has the same text."),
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

export function useCheckWarning(id: string, kind: SectionKind) {
  return useMutation({
    mutationFn: ({ warning, revision }: { warning: string | null; revision: number }) =>
      checkWarning(id, kind, warning, revision),
    onError: toastError,
    onSettled: useRefreshProposals(),
  });
}

export function useCheckConflict(id: string) {
  return useMutation({
    mutationFn: (conflict: Conflict) => checkConflict(id, conflict),
    onError: toastError,
    onSettled: useRefreshProposals(),
  });
}

export function useSubmitProposal(id: string) {
  return useMutation({
    mutationFn: (approverId?: string) => submitProposal(id, approverId),
    onSuccess: (notifications) => reportNotifications("Submitted for approval.", notifications),
    // The refresh can replace the panel, so a toast carries the reason.
    onError: toastError,
    onSettled: useRefreshApprovals(),
  });
}

export function useAskApprover(id: string, approvalId: string) {
  return useMutation({
    mutationFn: ({ id: approverId }: Approver) => askApprover(id, { approvalId, approverId }),
    onSuccess: (notifications, { name }) => reportNotifications(`${name} has been asked to approve this.`, notifications),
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

export function useResendEmails(id: string) {
  return useMutation({
    mutationFn: () => resendEmails(id),
    // The card stays and shows why if it failed again.
    onSuccess: ({ pending, failed }) => {
      if (failed > 0) toast.error("The email still didn't send. You can try again.");
      else if (pending) toast("The email is still on its way.");
      else toast.success("Email sent.");
    },
    onError: toastError,
    onSettled: useRefreshProposals(),
  });
}

export function useSendProposal(id: string) {
  const refresh = useRefreshProposals();
  const { keyFor, settle } = useIdempotencyKey();
  return useMutation({
    mutationFn: () => sendProposal(id, keyFor(id)),
    // The panel shows why a send failed, and keeps showing it.
    onSuccess: ({ status }) => {
      if (status === "sent") toast.success("Proposal sent.");
      if (status === "pending") toast("The proposal is still being sent. This page will update.");
      if (status === "failed") toast.error("The proposal didn't send. You can try again.");
    },
    onError: toastError,
    onSettled: (_data, error) => {
      settle(error);
      return refresh();
    },
  });
}

export function useEndLink(id: string) {
  return useMutation({
    mutationFn: () => endLink(id),
    onSuccess: () => toast.success("The client's link has ended."),
    onError: toastError,
    onSettled: useRefreshProposals(),
  });
}

export function useDownloadPdf({ id, version }: Proposal) {
  return useMutation({
    mutationFn: () => downloadPdf(getProposalPdf(id, version.versionNumber), version.companyName),
    onError: toastError,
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
