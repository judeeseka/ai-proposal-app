import { Chip } from "@/components/common/chip";
import type { ProposalStatus as Status } from "../types";

export const statuses = {
  draft: { label: "Draft", tone: "neutral" },
  pending_approval: { label: "Pending approval", tone: "warning" },
  changes_requested: { label: "Changes requested", tone: "accent" },
  approved: { label: "Approved", tone: "info" },
  sent: { label: "Sent", tone: "info" },
  accepted: { label: "Accepted", tone: "success" },
  declined: { label: "Declined", tone: "danger" },
} as const;

export function ProposalStatus({ status, sendFailed }: { status: Status; sendFailed: boolean }) {
  const { label, tone } = statuses[status];
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Chip tone={tone}>{label}</Chip>
      {sendFailed && <Chip tone="danger">Send failed</Chip>}
    </span>
  );
}
