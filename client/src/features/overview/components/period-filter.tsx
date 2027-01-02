import Link from "next/link";
import { cn } from "@/lib/utils";
import type { Period } from "../types";
import { periodViews } from "../utils";

const options: Period[] = ["week", "month", "year"];

/** Links, so each period has its own address. */
export function PeriodFilter({ period }: { period: Period }) {
  return (
    <nav aria-label="Performance period" className="flex w-full rounded-control bg-muted-surface p-1 sm:w-fit">
      {options.map((option) => (
        <Link
          key={option}
          href={option === "month" ? "/dashboard" : `/dashboard?period=${option}`}
          replace
          scroll={false}
          aria-current={option === period ? "true" : undefined}
          className={cn(
            "flex h-8 flex-1 items-center justify-center rounded-md px-4 text-[13px] font-medium",
            option === period ? "bg-surface text-ink" : "text-ink-muted hover:text-ink",
          )}
        >
          {periodViews[option].label}
        </Link>
      ))}
    </nav>
  );
}
