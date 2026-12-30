/** An expected failure. The message is safe to show the user; the code is for logs and tests. */
export class AppError extends Error {
  /** Set when the failure was already logged, so the user sees the same reference. */
  readonly referenceId?: string;

  constructor(
    readonly statusCode: number,
    message: string,
    readonly errorCode: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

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
