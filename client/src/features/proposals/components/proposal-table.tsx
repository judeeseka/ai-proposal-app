import { ProposalLink } from "@/components/common/proposal-link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDay } from "@/lib/format-date";
import type { ProposalSummary } from "../types";
import { ProposalStatus } from "./proposal-status";

export function ProposalTable({ proposals }: { proposals: ProposalSummary[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Proposal</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Owner</TableHead>
          <TableHead>Updated</TableHead>
          <TableHead className="text-right">Price</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {proposals.map((proposal) => (
          <TableRow key={proposal.id}>
            <TableCell>
              <ProposalLink proposal={proposal} />
            </TableCell>
            <TableCell>
              <ProposalStatus status={proposal.status} sendFailed={proposal.sendFailed} />
            </TableCell>
            <TableCell className="wrap-anywhere">{proposal.ownerName}</TableCell>
            <TableCell className="whitespace-nowrap">{formatDay(proposal.updatedAt)}</TableCell>
            <TableCell className="text-right">
              {/* Pricing is free text, so a long note is cut short here. */}
              <span className="line-clamp-2 wrap-anywhere">{proposal.estimatedPricing ?? "—"}</span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
