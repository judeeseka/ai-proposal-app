import { ProposalLink } from "@/components/common/proposal-link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatAgo } from "@/lib/format-date";
import type { PendingApproval } from "../types";

export function ApprovalTable({ approvals }: { approvals: PendingApproval[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Proposal</TableHead>
          <TableHead>Owner</TableHead>
          <TableHead className="text-right">Version</TableHead>
          <TableHead className="text-right">Submitted</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {approvals.map(({ proposalId, ownerName, versionNumber, submittedAt, ...names }) => (
          <TableRow key={proposalId}>
            <TableCell>
              <ProposalLink proposal={{ id: proposalId, ...names }} />
            </TableCell>
            <TableCell className="wrap-anywhere">{ownerName}</TableCell>
            <TableCell className="text-right tabular-nums">{versionNumber}</TableCell>
            <TableCell className="text-right whitespace-nowrap">{formatAgo(submittedAt)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
