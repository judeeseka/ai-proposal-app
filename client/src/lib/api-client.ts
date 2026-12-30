import axios from "axios";
import { signInPath } from "./return-path";

/** Calls this app's own /api, which passes requests on to Express. */
export const apiClient = axios.create({ baseURL: "/api" });

apiClient.interceptors.response.use(undefined, (error: unknown) => {
  // A failed sign-in is also a 401, and the form shows that one itself.
  if (axios.isAxiosError(error) && error.response?.status === 401 && error.config?.url !== "/auth/login") {
    window.location.assign(signInPath(window.location.pathname + window.location.search));
  }
  return Promise.reject(error);
});
