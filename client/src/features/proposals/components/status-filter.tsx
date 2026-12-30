"use client";

import { useRouter } from "next/navigation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ProposalStatus } from "../types";
import { statuses } from "./proposal-status";

const isStatus = (value: string): value is ProposalStatus => Object.hasOwn(statuses, value);

/** Ignores an address that names no real status. */
export const toStatus = (value: string | null) => (value && isStatus(value) ? value : undefined);

/** Seven statuses don't fit a segmented control on a phone. Changing it returns to the first page. */
export function StatusFilter({ status }: { status?: ProposalStatus }) {
  const router = useRouter();
  return (
    <div className="w-full sm:w-64">
      <Select
        value={status ?? "all"}
        onValueChange={(value) => router.push(`/dashboard/proposals${value === "all" ? "" : `?status=${value}`}`)}
      >
        <SelectTrigger aria-label="Filter by status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All statuses</SelectItem>
          {Object.entries(statuses).map(([value, { label }]) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
