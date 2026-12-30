import { apiClient } from "@/lib/api-client";
import type { ApprovalQueue } from "../types";

export const listApprovals = async () => (await apiClient.get<ApprovalQueue>("/approvals")).data;
