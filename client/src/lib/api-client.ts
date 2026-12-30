import axios from "axios";

/** Calls this app's own /api, which passes requests on to Express. */
export const apiClient = axios.create({ baseURL: "/api" });

apiClient.interceptors.response.use(undefined, (error: unknown) => {
  // A failed sign-in is also a 401, and the form shows that one itself.
  if (axios.isAxiosError(error) && error.response?.status === 401 && error.config?.url !== "/auth/login") {
    window.location.assign("/login");
  }
  return Promise.reject(error);
});
