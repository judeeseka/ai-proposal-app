export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = () => new AppError(404, "not_found", "We couldn't find that.");
export const unauthenticated = () => new AppError(401, "unauthenticated", "Please sign in.");
export const forbidden = () => new AppError(403, "forbidden", "You don't have permission to do that.");

/**
 * Describes an error for the server log. Drizzle puts query parameters in its
 * message (password hashes, token hashes, emails), so log the driver's error instead.
 */
export function describeError(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) return { message: String(error) };
  const source = "query" in error && error.cause instanceof Error ? error.cause : error;
  return {
    name: source.name,
    message: source.message,
    code: (source as NodeJS.ErrnoException).code,
    constraint: (source as { constraint?: string }).constraint,
    stack: source.stack,
  };
}

export function logError(referenceId: string, error: unknown, context: Record<string, unknown> = {}) {
  console.error(JSON.stringify({ level: "error", referenceId, ...context, error: describeError(error) }));
}
