import { Card } from "@/components/common/card";
import { formatDay } from "@/lib/format-date";
import type { Proposal } from "../types";

/** Every submission of this version and what was decided. */
export function ApprovalHistory({ proposal: { approvals, hasApprover } }: { proposal: Proposal }) {
  if (approvals.length === 0) return null;
  return (
    <Card title="Approval history">
      <ol className="divide-y divide-line">
        {approvals.map(({ id, submittedBy, submittedAt, decision, decidedBy, decidedAt, comment }) => (
          <li key={id} className="grid gap-1 py-3 wrap-anywhere first:pt-0 last:pb-0">
            {decision && decidedAt ? (
              <>
                <p className="font-medium">
                  {decision === "approved" ? "Approved" : "Changes requested"} by {decidedBy} on {formatDay(decidedAt)}
                </p>
                {comment && <p className="whitespace-pre-line">{comment}</p>}
              </>
            ) : (
              <p className="font-medium">
                {hasApprover
                  ? "Waiting for an approver"
                  : "Waiting, but nobody can approve this yet. Another approver has to be invited."}
              </p>
            )}
            <p className="text-[13px] text-ink-muted">
              Submitted by {submittedBy} on {formatDay(submittedAt)}
            </p>
          </li>
        ))}
      </ol>
    </Card>
  );
}
