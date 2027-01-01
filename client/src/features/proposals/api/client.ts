import { apiClient } from "@/lib/api-client";
import type { Conflict, Decision, NoteIntake, Notifications, Proposal, ProposalPage, ProposalStatus, SectionKind, SendResult, Term } from "../types";
import type { IntakeForm } from "../utils";

export const listProposals = async (cursor?: string, status?: ProposalStatus) =>
  (await apiClient.get<ProposalPage>("/proposals", { params: { cursor, status } })).data;

/** The latest version, unless one is named. */
export const getProposal = async (id: string, version?: string) =>
  (await apiClient.get<{ proposal: Proposal }>(`/proposals/${id}`, { params: { version } })).data.proposal;

export const createProposal = async (form: IntakeForm) =>
  (await apiClient.post<{ id: string }>("/proposals", form)).data;

export const updateIntake = async (id: string, form: IntakeForm) => {
  await apiClient.patch(`/proposals/${id}/intake`, form);
};

export const pasteMaterial = async (id: string, text: string) => {
  await apiClient.post(`/proposals/${id}/materials`, { text });
};

/** The file is the whole request body. */
const postFile = <T>(path: string, file: File) =>
  apiClient.post<T>(path, file, {
    params: { filename: file.name },
    headers: { "Content-Type": "application/octet-stream" },
  });

export const uploadMaterial = async (id: string, file: File) => {
  await postFile(`/proposals/${id}/materials/upload`, file);
};

/** Nothing is saved. The answer fills the form. */
export const readNote = async (note: string | File) =>
  (typeof note === "string"
    ? await apiClient.post<{ intake: NoteIntake }>("/proposals/notes", { text: note })
    : await postFile<{ intake: NoteIntake }>("/proposals/notes/upload", note)
  ).data.intake;

/** All of it. The proposal itself carries only a preview. */
export const getMaterialText = async (id: string, materialId: string) =>
  (await apiClient.get<{ text: string }>(`/proposals/${id}/materials/${materialId}`)).data.text;

export const decideMaterial = async (id: string, materialId: string, kept: boolean) => {
  await apiClient.patch(`/proposals/${id}/materials/${materialId}`, { kept });
};

export const deleteMaterial = async (id: string, materialId: string) => {
  await apiClient.delete(`/proposals/${id}/materials/${materialId}`);
};

export const generateDraft = async (id: string, replace: boolean) => {
  await apiClient.post(`/proposals/${id}/generate`, { replace });
};

export const updateSection = async (id: string, kind: SectionKind, content: string, revision: number) => {
  await apiClient.patch(`/proposals/${id}/sections/${kind}`, { content, revision });
};

/** Names the text that was edited, so a newer one isn't overwritten. */
export const updateTerm = async (id: string, term: Term, body: { content: string; previous: string | null }) => {
  await apiClient.patch(`/proposals/${id}/terms/${term}`, body);
};

export const regenerateSection = async (id: string, kind: SectionKind, instruction: string) => {
  await apiClient.post(`/proposals/${id}/sections/${kind}/regenerate`, { instruction });
};

export const chooseText = async (id: string, kind: SectionKind, choice: "keep" | "discard", revision: number) => {
  await apiClient.post(`/proposals/${id}/sections/${kind}/candidate`, { choice, revision });
};

/** Settles one warning by its text, or with null confirms text written before the inputs changed. */
export const checkWarning = async (id: string, kind: SectionKind, warning: string | null, revision: number) => {
  await apiClient.post(`/proposals/${id}/sections/${kind}/check`, { warning, revision });
};

export const checkConflict = async (id: string, { field, formValue, materialValue, source }: Conflict) => {
  await apiClient.post(`/proposals/${id}/conflicts/check`, { field, formValue, materialValue, source });
};

/** Without an approver, the server picks the only one there is. */
export const submitProposal = async (id: string, approverId?: string) =>
  (await apiClient.post<{ notifications: Notifications }>(`/proposals/${id}/submit`, approverId && { approverId })).data
    .notifications;

export const askApprover = async (id: string, body: { approvalId: string; approverId: string }) =>
  (await apiClient.post<{ notifications: Notifications }>(`/proposals/${id}/approver`, body)).data.notifications;

/** Names the submission that was read, so a newer one can't be approved unseen. */
export const decideApproval = async (id: string, body: { approvalId: string; decision: Decision; comment: string }) =>
  (await apiClient.post<{ notifications: Notifications }>(`/proposals/${id}/decision`, body)).data.notifications;

/** Only what failed is sent again. */
export const resendEmails = async (id: string) =>
  (await apiClient.post<{ notifications: Notifications }>(`/proposals/${id}/notifications/resend`)).data.notifications;

/** The key stops a retry from emailing the client twice. */
export const sendProposal = async (id: string, idempotencyKey: string) =>
  (
    await apiClient.post<{ delivery: SendResult }>(`/proposals/${id}/send`, undefined, {
      headers: { "Idempotency-Key": idempotencyKey },
    })
  ).data.delivery;

export const endLink = async (id: string) => {
  await apiClient.post(`/proposals/${id}/link/revoke`);
};

export const getProposalPdf = (id: string, version: number) =>
  apiClient.get<Blob>(`/proposals/${id}/pdf`, { params: { version }, responseType: "blob" });

export const createVersion = async (id: string) =>
  (await apiClient.post<{ versionNumber: number }>(`/proposals/${id}/versions`)).data;
