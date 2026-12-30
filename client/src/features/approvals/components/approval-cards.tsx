import { ProposalLink } from "@/components/common/proposal-link";
import { formatAgo } from "@/lib/format-date";
import type { PendingApproval } from "../types";

/** The small-screen form of the approvals table. */
export function ApprovalCards({ approvals }: { approvals: PendingApproval[] }) {
  return (
    <ul className="divide-y divide-line">
      {approvals.map(({ proposalId, ownerName, versionNumber, submittedAt, ...names }) => (
        <li key={proposalId} className="grid gap-3 p-4">
          <ProposalLink proposal={{ id: proposalId, ...names }} />
          <div className="flex flex-wrap justify-between gap-2 text-ink-muted">
            <span className="wrap-anywhere">
              {ownerName} · Version {versionNumber}
            </span>
            <span className="text-xs">Submitted {formatAgo(submittedAt)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
