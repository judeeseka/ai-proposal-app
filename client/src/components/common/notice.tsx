import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

/** Something to look at that isn't an error. */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 rounded-control bg-warning-soft px-3 py-2 text-[13px] text-warning">
      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 wrap-anywhere">{children}</div>
    </div>
  );
}
