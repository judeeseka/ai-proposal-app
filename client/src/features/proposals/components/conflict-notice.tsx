"use client";

import { Notice } from "@/components/common/notice";
import { useCheckConflict } from "../hooks/use-proposal-mutations";
import type { Proposal } from "../types";
import { fieldLabels } from "../utils";
import { CheckButton } from "./check-button";

/** Where supporting material says something else than the intake, until the owner settles it. */
export function ConflictNotice({ proposal }: { proposal: Proposal }) {
  const check = useCheckConflict(proposal.id);
  const open = proposal.conflicts.filter(({ checked }) => !checked);
  if (open.length === 0) return null;
  const locked = check.isPending || proposal.run?.status === "running";

  return (
    <Notice>
      <p className="font-medium">Supporting material disagrees with the intake. The draft follows the intake.</p>
      <ul className="mt-1 grid list-disc gap-2 pl-4">
        {open.map((conflict) => {
          const { field, formValue, materialValue, source } = conflict;
          return (
            <li key={`${field} ${formValue} ${materialValue} ${source}`}>
              {fieldLabels[field]}: “{formValue}” in the intake, “{materialValue}” in {source}
              {proposal.canEdit && (
                <div>
                  <CheckButton
                    about={`${fieldLabels[field]} in ${source}`}
                    disabled={locked}
                    onCheck={() => check.mutate(conflict)}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {proposal.canEdit && (
        <p className="mt-2">If the intake is wrong, correct it first. Mark each one as checked once it is settled.</p>
      )}
    </Notice>
  );
}
