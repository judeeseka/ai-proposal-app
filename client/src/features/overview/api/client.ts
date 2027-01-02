import { apiClient } from "@/lib/api-client";
import type { Overview, Performance, Period } from "../types";

export const getOverview = async () => (await apiClient.get<Overview>("/overview")).data;

export const getPerformance = async (period: Period) =>
  (await apiClient.get<Performance>("/overview/performance", { params: { period } })).data;
