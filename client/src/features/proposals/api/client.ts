import { apiClient } from "@/lib/api-client";
import type { Proposal, ProposalPage, SectionKind } from "../types";
import type { IntakeForm } from "../utils";

export const listProposals = async (cursor?: string) =>
  (await apiClient.get<ProposalPage>("/proposals", { params: { cursor } })).data;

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
export const uploadMaterial = async (id: string, file: File) => {
  await apiClient.post(`/proposals/${id}/materials/upload`, file, {
    params: { filename: file.name },
    headers: { "Content-Type": "application/octet-stream" },
  });
};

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

export const regenerateSection = async (id: string, kind: SectionKind, instruction: string) => {
  await apiClient.post(`/proposals/${id}/sections/${kind}/regenerate`, { instruction });
};

export const chooseText = async (id: string, kind: SectionKind, choice: "keep" | "discard", revision: number) => {
  await apiClient.post(`/proposals/${id}/sections/${kind}/candidate`, { choice, revision });
};

export const createVersion = async (id: string) =>
  (await apiClient.post<{ versionNumber: number }>(`/proposals/${id}/versions`)).data;
