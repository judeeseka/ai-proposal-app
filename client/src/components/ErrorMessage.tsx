import type { ApiError } from "@/lib/api";

export function ErrorMessage({ error }: { error: ApiError | null }) {
  // The live region stays mounted so screen readers announce changes.
  return (
    <div role="alert">
      {error && (
        <div className="notice notice-error">
          {error.message}
          {error.referenceId && <small>Reference: {error.referenceId}</small>}
        </div>
      )}
    </div>
  );
}
