import Link from "next/link";
import { Card } from "@/components/common/card";
import { Chip } from "@/components/common/chip";
import { ProposalLink } from "@/components/common/proposal-link";
import { Button } from "@/components/ui/button";
import { formatDay } from "@/lib/format-date";
import type { Overview } from "../types";

const reasons = {
  returned: { label: "Changes requested", tone: "accent", action: "Revise" },
  send_failed: { label: "Send failed", tone: "danger", action: "Retry send" },
  not_sent: { label: "Approved, not sent", tone: "info", action: "Send to client" },
  link_expired: { label: "Client link expired", tone: "warning", action: "Send new link" },
} as const;

/** Proposals that wait for their owner. The button opens the proposal, where the work is done and confirmed. */
export function ActionList({ actions: { items, hasMore } }: { actions: Overview["actions"] }) {
  return (
    <Card title="Needs your action" description="Your proposals that can't move on without you, longest wait first.">
      {items.length === 0 ? (
        <p className="text-ink-muted">Nothing needs you right now.</p>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((item) => {
            const { label, tone, action } = reasons[item.reason];
            return (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="grid min-w-0 gap-2">
                  <ProposalLink proposal={item} />
                  <div className="flex flex-wrap items-center gap-2">
                    <Chip tone={tone}>{label}</Chip>
                    <span className="text-xs text-ink-muted">Updated {formatDay(item.updatedAt)}</span>
                  </div>
                </div>
                <Button asChild variant="secondary">
                  <Link
                    href={`/dashboard/proposals/${item.id}`}
                    aria-label={`${action}: ${item.companyName ?? "Untitled proposal"}`}
                  >
                    {action}
                  </Link>
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {hasMore && <p className="text-ink-muted">These have waited longest. More appear as you work through them.</p>}
    </Card>
  );
}
