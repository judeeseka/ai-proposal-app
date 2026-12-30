import { handleApiError } from "@/lib/handle-api-error";

/** The live region stays mounted so screen readers announce changes. */
export function FormError({ error }: { error: unknown }) {
  const details = error ? handleApiError(error) : null;
  return (
    <div role="alert" className="empty:hidden">
      {details && (
        <div className="rounded-control border border-danger px-3 py-2 wrap-anywhere text-danger">
          {details.message}
          {details.referenceId && <p className="mt-1 text-xs">Reference: {details.referenceId}</p>}
        </div>
      )}
    </div>
  );
}
