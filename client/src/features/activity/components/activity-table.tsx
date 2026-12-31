import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMoment } from "@/lib/format-date";
import type { ActivityEntry } from "../types";
import { describeActor } from "../utils";
import { ActivityAction, ActivityProposal } from "./activity-details";

export function ActivityTable({ entries }: { entries: ActivityEntry[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Activity</TableHead>
          <TableHead>Proposal</TableHead>
          <TableHead>By</TableHead>
          <TableHead className="text-right">When</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {entries.map((entry) => (
          <TableRow key={entry.id}>
            <TableCell>
              <ActivityAction entry={entry} />
            </TableCell>
            <TableCell>{entry.proposalId ? <ActivityProposal entry={entry} /> : "—"}</TableCell>
            <TableCell className="wrap-anywhere">{describeActor(entry)}</TableCell>
            <TableCell className="text-right whitespace-nowrap">{formatMoment(entry.createdAt)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
