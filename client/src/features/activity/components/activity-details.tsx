import Link from "next/link";
import { Chip } from "@/components/common/chip";
import type { ActivityEntry } from "../types";
import { describeAction } from "../utils";

/** What happened, to whom, and the reference to look up when it failed. */
export function ActivityAction({ entry }: { entry: ActivityEntry }) {
  const { outcome, targetName, errorRef } = entry;
  return (
    <div className="grid gap-1">
      <p className="flex flex-wrap items-center gap-2 font-medium wrap-anywhere">
        {describeAction(entry)}
        {outcome === "failure" && <Chip tone="danger">Failed</Chip>}
      </p>
      {targetName && <p className="text-xs wrap-anywhere text-ink-muted">For {targetName}</p>}
      {errorRef && <p className="text-xs break-all text-ink-muted">Reference: {errorRef}</p>}
    </div>
  );
}

export function ActivityProposal({ entry: { proposalId, companyName, versionNumber } }: { entry: ActivityEntry }) {
  if (!proposalId) return null;
  return (
    <div>
      <Link
        href={{ pathname: `/dashboard/proposals/${proposalId}`, query: versionNumber ? { version: versionNumber } : {} }}
        className="font-medium wrap-anywhere hover:underline"
      >
        {companyName ?? "Untitled proposal"}
      </Link>
      {versionNumber && <p className="text-xs text-ink-muted">Version {versionNumber}</p>}
    </div>
  );
}
