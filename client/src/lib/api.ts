export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly referenceId?: string,
  ) {
    super(message);
  }
}

/** Calls the API from the browser. Returns undefined for empty responses. */
export async function api<T = void>(path: string, body?: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("offline", "We couldn't reach the server. Check your connection and try again.");
  }
  const data = await response.json().catch(() => undefined);
  if (response.ok) return data as T;
  if (response.status === 401 && path !== "/auth/login") window.location.assign("/login");
  throw new ApiError(
    String(response.status),
    data?.error ?? "The server didn't respond as expected. Please try again.",
    data?.referenceId,
  );
}

export const toApiError = (error: unknown) =>
  error instanceof ApiError ? error : new ApiError("unknown", "Something went wrong. Please try again.");
