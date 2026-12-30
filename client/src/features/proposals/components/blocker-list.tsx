import { Card } from "@/components/common/card";
import type { Proposal } from "../types";
import { findBlockers } from "../utils";

export function BlockerList({ proposal }: { proposal: Proposal }) {
  const blockers = findBlockers(proposal);
  if (proposal.sections.length === 0 || blockers.length === 0) return null;
  return (
    <Card title="Still to resolve" description="Settle these before the proposal goes for approval.">
      <ul className="grid list-disc gap-1 pl-5">
        {blockers.map((blocker) => (
          <li key={blocker}>{blocker}</li>
        ))}
      </ul>
    </Card>
  );
}
