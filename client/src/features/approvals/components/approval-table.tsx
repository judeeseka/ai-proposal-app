import { ProposalLink } from "@/components/common/proposal-link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatAgo } from "@/lib/format-date";
import type { PendingApproval } from "../types";
import { Asked } from "./asked";

export function ApprovalTable({ approvals }: { approvals: PendingApproval[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Proposal</TableHead>
          <TableHead>Owner</TableHead>
          <TableHead>Asked</TableHead>
          <TableHead className="text-right">Version</TableHead>
          <TableHead className="text-right">Submitted</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {approvals.map((approval) => (
          <TableRow key={approval.proposalId}>
            <TableCell>
              <ProposalLink proposal={{ ...approval, id: approval.proposalId }} />
            </TableCell>
            <TableCell className="wrap-anywhere">{approval.ownerName}</TableCell>
            <TableCell>
              <Asked approval={approval} />
            </TableCell>
            <TableCell className="text-right tabular-nums">{approval.versionNumber}</TableCell>
            <TableCell className="text-right whitespace-nowrap">{formatAgo(approval.submittedAt)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
