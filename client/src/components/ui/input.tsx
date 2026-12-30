import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Text is 16px on small screens, because iOS zooms the page when a smaller field gets focus. */
export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-10 w-full min-w-0 rounded-control border border-field bg-surface px-3 text-base read-only:bg-muted-surface disabled:opacity-60 aria-invalid:border-danger md:text-sm",
        className,
      )}
      {...props}
    />
  );
}
