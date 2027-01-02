import { apiClient } from "@/lib/api-client";
import type { Overview } from "../types";

export const getOverview = async () => (await apiClient.get<Overview>("/overview")).data;
