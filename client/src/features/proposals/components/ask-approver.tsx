"use client";

import { UserPlus } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { useAskApprover } from "../hooks/use-proposal-mutations";
import type { Approval, Approver } from "../types";
import { ApproverSelect } from "./approver-select";

type Props = { proposalId: string; approval: Approval; approvers: Approver[] };

/** For the owner, when the person they asked hasn't answered. Anyone asked before can still decide. */
export function AskApprover({ proposalId, approval, approvers }: Props) {
  const ask = useAskApprover(proposalId, approval.id);
  const others = approvers.filter(({ id }) => id !== approval.askedId);
  const [picked, setPicked] = useState("");
  const chosen = others.find(({ id }) => id === picked) ?? (others.length === 1 ? others[0] : undefined);
  if (others.length === 0) return null;

  const title = approval.askedId ? "Ask another approver" : "Ask an approver";
  return (
    <ConfirmDialog
      title={title}
      confirmLabel="Ask"
      confirmDisabled={!chosen}
      onConfirm={() => chosen && ask.mutate(chosen)}
      trigger={
        <Button variant="secondary" className="my-2 justify-self-start" disabled={ask.isPending}>
          <UserPlus aria-hidden />
          {ask.isPending ? "Asking…" : title}
        </Button>
      }
      details={<ApproverSelect approvers={others} value={chosen?.id ?? ""} onChange={setPicked} />}
    >
      We&apos;ll email them a link to this proposal.
      {approval.askedName && ` ${approval.askedName} can still decide too.`}
    </ConfirmDialog>
  );
}
