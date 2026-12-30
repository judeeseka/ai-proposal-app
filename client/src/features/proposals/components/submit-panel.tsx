import { Send } from "lucide-react";
import { Card } from "@/components/common/card";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Notice } from "@/components/common/notice";
import { Button } from "@/components/ui/button";
import type { Proposal } from "../types";
import { findConcerns } from "../utils";

type Props = {
  proposal: Proposal;
  disabled: boolean;
  unsaved: boolean;
  submitting: boolean;
  onSubmit: () => void;
};

/** Lists what must be settled, then hands the proposal to an approver (FR-14, FR-15). */
export function SubmitPanel({ proposal, disabled, unsaved, submitting, onSubmit }: Props) {
  const { blockers, sections, hasApprover } = proposal;
  if (sections.length === 0) return null;
  const concerns = findConcerns(sections);

  return (
    <Card title="Submit for approval" description="Someone who didn't write this proposal checks it before it can be sent.">
      {blockers.length > 0 && (
        <div className="grid gap-1">
          <p className="font-medium">Still to resolve</p>
          <ul className="grid list-disc gap-1 pl-5">
            {blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        </div>
      )}
      {!hasApprover && (
        <Notice>Nobody can approve this yet. Another approver has to be invited, because authors can&apos;t approve their own work.</Notice>
      )}
      {unsaved && <p className="text-ink-muted">Save or discard your open changes before you submit.</p>}
      <ConfirmDialog
        title="Submit for approval?"
        confirmLabel="Submit"
        onConfirm={onSubmit}
        trigger={
          <Button
            variant="dark"
            className="justify-self-start"
            disabled={disabled || unsaved || blockers.length > 0}
          >
            <Send aria-hidden />
            {submitting ? "Submitting…" : "Submit for approval"}
          </Button>
        }
        details={
          concerns.length > 0 && (
            <Notice>
              <p className="font-medium">Check these first. The approver sees them too.</p>
              <ul className="mt-1 grid list-disc gap-1 pl-4">
                {concerns.map((concern) => (
                  <li key={concern}>{concern}</li>
                ))}
              </ul>
            </Notice>
          )
        }
      >
        You can&apos;t change the proposal while it waits for a decision.
      </ConfirmDialog>
    </Card>
  );
}
