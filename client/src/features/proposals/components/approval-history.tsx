import { Card } from "@/components/common/card";
import { formatDay } from "@/lib/format-date";
import type { Approval, Proposal } from "../types";
import { AskApprover } from "./ask-approver";

/** Who the proposal is waiting for, and a way for the owner to ask someone else. */
function Waiting({ proposal, approval }: { proposal: Proposal; approval: Approval }) {
  const { id, hasApprover, askedUnavailable, approvers = [] } = proposal;
  const { askedName, askedAt } = approval;
  return (
    <>
      <p className="font-medium">
        {!hasApprover
          ? "Waiting, but nobody can approve this yet. Another approver has to be invited."
          : askedName && askedAt
            ? `Waiting for ${askedName}, asked on ${formatDay(askedAt)}`
            : "Waiting for an approver"}
      </p>
      {hasApprover && askedUnavailable && <p>{askedName} can no longer approve this. Someone else has to be asked.</p>}
      <AskApprover proposalId={id} approval={approval} approvers={approvers} />
    </>
  );
}

/** Every submission of this version and what was decided. */
export function ApprovalHistory({ proposal }: { proposal: Proposal }) {
  const { approvals } = proposal;
  if (approvals.length === 0) return null;
  return (
    <Card title="Approval history">
      <ol className="divide-y divide-line">
        {approvals.map((approval) => {
          const { id, submittedBy, submittedAt, decision, decidedBy, decidedAt, comment } = approval;
          return (
            <li key={id} className="grid gap-1 py-3 wrap-anywhere first:pt-0 last:pb-0">
              {decision && decidedAt ? (
                <>
                  <p className="font-medium">
                    {decision === "approved" ? "Approved" : "Changes requested"} by {decidedBy} on {formatDay(decidedAt)}
                  </p>
                  {comment && <p className="whitespace-pre-line">{comment}</p>}
                </>
              ) : (
                <Waiting proposal={proposal} approval={approval} />
              )}
              <p className="text-[13px] text-ink-muted">
                Submitted by {submittedBy} on {formatDay(submittedAt)}
              </p>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
