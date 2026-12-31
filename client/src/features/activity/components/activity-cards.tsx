import { formatMoment } from "@/lib/format-date";
import type { ActivityEntry } from "../types";
import { describeActor } from "../utils";
import { ActivityAction, ActivityProposal } from "./activity-details";

/** The small-screen form of the activity table. */
export function ActivityCards({ entries }: { entries: ActivityEntry[] }) {
  return (
    <ul className="divide-y divide-line">
      {entries.map((entry) => (
        <li key={entry.id} className="grid gap-3 p-4">
          <ActivityAction entry={entry} />
          <ActivityProposal entry={entry} />
          <div className="flex flex-wrap justify-between gap-2 text-xs text-ink-muted">
            <span className="wrap-anywhere">{describeActor(entry)}</span>
            <span>{formatMoment(entry.createdAt)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
