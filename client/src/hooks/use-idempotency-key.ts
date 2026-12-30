import { useRef } from "react";
import { handleApiError } from "@/lib/handle-api-error";

/**
 * One key per attempt. A retry after a dropped connection or server fault keeps its key, because the
 * first try may have gone through. Any clear answer, or different content, starts a new one.
 */
export function useIdempotencyKey() {
  const attempt = useRef<{ content: string; key: string } | null>(null);

  return {
    keyFor(content: string) {
      if (attempt.current?.content !== content) attempt.current = { content, key: crypto.randomUUID() };
      return attempt.current.key;
    },
    settle(error: unknown) {
      const { status } = error ? handleApiError(error) : { status: 200 };
      if (status !== undefined && status < 500) attempt.current = null;
    },
  };
}
