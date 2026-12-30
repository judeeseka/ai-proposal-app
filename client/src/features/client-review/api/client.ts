import { apiClient } from "@/lib/api-client";
import type { ClientDecision, ClientResponse, Review } from "../types";

/** The token is sent in the body, never in an address. */
export const viewProposal = async (token: string) =>
  (await apiClient.post<Review>("/client-review/view", { token })).data;

export const getPdf = (token: string) =>
  apiClient.post<Blob>("/client-review/pdf", { token }, { responseType: "blob" });

export const sendResponse = async (body: { token: string; decision: ClientDecision; comment: string }) =>
  (await apiClient.post<{ response: ClientResponse }>("/client-review/decision", body)).data.response;
