import { apiClient } from "@/lib/api-client";
import type { ActivityFilter, ActivityPage } from "../types";

export const listActivity = async (filter: ActivityFilter, cursor?: string) =>
  (await apiClient.get<ActivityPage>("/activity", { params: { filter, cursor } })).data;
