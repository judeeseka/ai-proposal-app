import Link from "next/link";
import type { Counts } from "../types";

const stats: { key: keyof Counts; label: string; caption: string; status?: string }[] = [
  { key: "total", label: "Total", caption: "All proposals" },
  { key: "pendingApproval", label: "Pending approval", caption: "Waiting for an approver", status: "pending_approval" },
  { key: "sent", label: "Sent", caption: "Waiting for the client", status: "sent" },
  { key: "accepted", label: "Accepted", caption: "Agreed by the client", status: "accepted" },
];

/** Each one opens the list it counts. */
export function StatCards({ counts }: { counts: Counts }) {
  return (
    <ul aria-label="Proposal counts" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {stats.map(({ key, label, caption, status }) => (
        <li key={key}>
          <Link
            href={{ pathname: "/dashboard/proposals", query: status && { status } }}
            className="grid h-full content-start gap-1 rounded-card border border-line bg-surface p-4 hover:bg-muted-surface"
          >
            <span className="text-xs text-ink-muted">{label}</span>
            <span className="text-[22px] leading-7 font-bold">{counts[key].toLocaleString("en")}</span>
            <span className="text-[11px] text-ink-muted">{caption}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
