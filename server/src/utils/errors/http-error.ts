import { AppError } from "./app-error.js";

export class BadRequestError extends AppError {
  constructor(message = "Check the form and try again.", code = "invalid_input") {
    super(400, message, code);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Please sign in.", code = "unauthenticated") {
    super(401, message, code);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You don't have permission to do that.", code = "forbidden") {
    super(403, message, code);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "We couldn't find that.", code = "not_found") {
    super(404, message, code);
  }
}

export class ConflictError extends AppError {
  constructor(message = "That conflicts with an existing record.", code = "conflict") {
    super(409, message, code);
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(message = "That request is too large.", code = "too_large") {
    super(413, message, code);
  }
}

export class UnprocessableEntityError extends AppError {
  constructor(message = "That request can't be processed.", code = "unprocessable") {
    super(422, message, code);
  }
}

export class RateLimitError extends AppError {
  constructor(message = "Too many attempts. Please wait 15 minutes and try again.", code = "rate_limited") {
    super(429, message, code);
  }
}

export class InternalError extends AppError {
  constructor(message = "Something went wrong. Please try again.", code = "internal_error") {
    super(500, message, code);
  }
}

export class DocumentError extends AppError {
  constructor(override readonly referenceId: string) {
    super(500, "The PDF couldn't be created. Please try again.", "pdf_failed");
  }
}

/** Claude failed while someone waited. The message says why and is safe to show. */
export class ClaudeFailedError extends AppError {
  constructor(
    message: string,
    override readonly referenceId: string,
  ) {
    super(502, message, "claude_failed");
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = "The service is temporarily unavailable. Please try again.", code = "unavailable") {
    super(503, message, code);
  }
}
