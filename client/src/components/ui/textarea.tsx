import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Grows with its text. Matches Input. */
export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "field-sizing-content max-h-96 min-h-24 w-full min-w-0 rounded-control border border-field bg-surface px-3 py-2 text-base disabled:opacity-60 aria-invalid:border-danger md:text-sm",
        className,
      )}
      {...props}
    />
  );
}
