"use client";

import Link from "next/link";
import { useCurrentUser } from "@/providers/current-user-provider";
import { cn } from "@/lib/utils";
import type { ActivityFilter as Filter } from "../types";
import { filterLabels } from "../utils";

const forSalespeople: Filter[] = ["all", "failures"];
const forApprovers: Filter[] = ["all", "proposals", "accounts", "failures"];

/** Links, so each filter has its own address. Changing it returns to the first page. */
export function ActivityFilter({ filter }: { filter: Filter }) {
  const options = useCurrentUser().role === "approver" ? forApprovers : forSalespeople;
  return (
    <nav aria-label="Filter activity" className="flex w-full rounded-control bg-muted-surface p-1 sm:w-fit">
      {options.map((option) => (
        <Link
          key={option}
          href={option === "all" ? "/dashboard/activity" : `/dashboard/activity?filter=${option}`}
          aria-current={option === filter ? "true" : undefined}
          className={cn(
            "flex h-8 flex-1 items-center justify-center rounded-md px-2 text-[13px] font-medium sm:px-4",
            option === filter ? "bg-surface text-ink" : "text-ink-muted hover:text-ink",
          )}
        >
          {filterLabels[option]}
        </Link>
      ))}
    </nav>
  );
}
