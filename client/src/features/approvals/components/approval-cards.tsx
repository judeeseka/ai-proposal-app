import { ProposalLink } from "@/components/common/proposal-link";
import { formatAgo } from "@/lib/format-date";
import type { PendingApproval } from "../types";
import { Asked } from "./asked";

/** The small-screen form of the approvals table. */
export function ApprovalCards({ approvals }: { approvals: PendingApproval[] }) {
  return (
    <ul className="divide-y divide-line">
      {approvals.map((approval) => (
        <li key={approval.proposalId} className="grid gap-3 p-4">
          <ProposalLink proposal={{ ...approval, id: approval.proposalId }} />
          <div className="flex flex-wrap justify-between gap-2 text-ink-muted">
            <span className="wrap-anywhere">
              {approval.ownerName} · Version {approval.versionNumber}
            </span>
            <span className="text-xs">Submitted {formatAgo(approval.submittedAt)}</span>
          </div>
          <p className="text-ink-muted">
            Asked: <Asked approval={approval} />
          </p>
        </li>
      ))}
    </ul>
  );
}
