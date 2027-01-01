import { Chip } from "@/components/common/chip";
import { cn } from "@/lib/utils";
import type { User } from "../types";

const statuses = {
  active: { label: "Active", tone: "success" },
  invited: { label: "Invited", tone: "warning" },
  deactivated: { label: "Deactivated", tone: "neutral" },
} as const;

const inviteNotes = {
  pending: "Email still being confirmed. Resend it only if it doesn't arrive.",
  sent: "Email sent",
  failed: "Email failed",
};

export function UserStatus({ user: { status, invite } }: { user: User }) {
  const { label, tone } = statuses[status];
  return (
    <div className="grid justify-items-start gap-1">
      <Chip tone={tone}>{label}</Chip>
      {invite && (
        <div className={cn("text-xs wrap-anywhere", invite.status === "failed" ? "text-danger" : "text-ink-muted")}>
          {inviteNotes[invite.status]}
          {invite.status === "failed" && invite.error && `: ${invite.error}`}
          {invite.errorRef && <p>Reference: {invite.errorRef}</p>}
        </div>
      )}
    </div>
  );
}
