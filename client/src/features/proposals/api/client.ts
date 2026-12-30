import { apiClient } from "@/lib/api-client";
import type { Proposal, ProposalPage } from "../types";
import type { IntakeForm } from "../utils";

export const listProposals = async (cursor?: string) =>
  (await apiClient.get<ProposalPage>("/proposals", { params: { cursor } })).data;

export const getProposal = async (id: string) =>
  (await apiClient.get<{ proposal: Proposal }>(`/proposals/${id}`)).data.proposal;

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
