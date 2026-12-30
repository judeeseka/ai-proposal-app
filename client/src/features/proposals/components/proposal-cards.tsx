import { ProposalLink } from "@/components/common/proposal-link";
import { formatDay } from "@/lib/format-date";
import type { ProposalSummary } from "../types";
import { ProposalStatus } from "./proposal-status";

/** The small-screen form of the proposals table. */
export function ProposalCards({ proposals }: { proposals: ProposalSummary[] }) {
  return (
    <ul className="divide-y divide-line">
      {proposals.map((proposal) => (
        <li key={proposal.id} className="grid gap-3 p-4">
          <ProposalLink proposal={proposal} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ProposalStatus status={proposal.status} sendFailed={proposal.sendFailed} />
            <span className="text-xs text-ink-muted">Updated {formatDay(proposal.updatedAt)}</span>
          </div>
          <div className="flex flex-wrap justify-between gap-2 text-ink-muted">
            <span className="wrap-anywhere">{proposal.ownerName}</span>
            {proposal.estimatedPricing && (
              <span className="line-clamp-2 wrap-anywhere">{proposal.estimatedPricing}</span>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
