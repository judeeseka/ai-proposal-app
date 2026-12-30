import { isAxiosError } from "axios";

export type ApiError = { message: string; referenceId?: string; status?: number };

const text = (value: unknown) => (typeof value === "string" && value ? value : undefined);

/** Turns any failed request into something to show. Express answers with { error, referenceId }. */
export function handleApiError(error: unknown): ApiError {
  if (!isAxiosError<{ error?: unknown; referenceId?: unknown }>(error)) {
    return { message: "Something went wrong. Please try again." };
  }
  if (!error.response) {
    return { message: "We couldn't reach the server. Check your connection and try again." };
  }
  const { data, status } = error.response;
  return {
    message: text(data?.error) ?? "The server didn't respond as expected. Please try again.",
    referenceId: text(data?.referenceId),
    status,
  };
}
