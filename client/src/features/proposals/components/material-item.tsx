"use client";

import { Trash2 } from "lucide-react";
import { Chip } from "@/components/common/chip";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { useDecideMaterial, useDeleteMaterial } from "../hooks/use-proposal-mutations";
import type { Material } from "../types";
import { isUsed, needsDecision } from "../utils";

const labels = {
  related: { text: "Related", tone: "success" },
  partly_related: { text: "Partly related", tone: "warning" },
  unrelated: { text: "Unrelated", tone: "danger" },
} as const;

type Props = { proposalId: string; item: Material; canEdit: boolean; disabled: boolean };

export function MaterialItem({ proposalId, item, canEdit, disabled }: Props) {
  const decide = useDecideMaterial(proposalId);
  const remove = useDeleteMaterial(proposalId);
  const name = item.filename ?? "Pasted text";
  const undecided = needsDecision(item);
  const busy = disabled || decide.isPending || remove.isPending;

  const choice = (kept: boolean, label: string) => (
    <Button
      variant="secondary"
      disabled={busy}
      aria-label={`${label}: ${name}`}
      onClick={() => decide.mutate({ materialId: item.id, kept })}
    >
      {label}
    </Button>
  );

  return (
    <li className="grid gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium wrap-anywhere">{name}</span>
        {item.relevance ? (
          <Chip tone={labels[item.relevance].tone}>{labels[item.relevance].text}</Chip>
        ) : (
          <Chip>Not checked yet</Chip>
        )}
        {item.kept === false && <Chip>Left out</Chip>}
        {undecided && <Chip tone="warning">Needs your decision</Chip>}
      </div>
      <p className="line-clamp-2 text-[13px] wrap-anywhere text-ink-muted">{item.preview}</p>
      <p className="text-xs text-ink-muted">{item.characters.toLocaleString("en")} characters</p>
      {item.relevanceReason && <p className="text-[13px] wrap-anywhere">{item.relevanceReason}</p>}
      {!!item.otherClients?.length && (
        <p className="text-[13px] wrap-anywhere text-warning">Names other clients: {item.otherClients.join(", ")}</p>
      )}
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          {(undecided || item.kept === false) && choice(true, "Keep")}
          {(undecided || item.kept || isUsed(item)) && choice(false, "Leave out")}
          <ConfirmDialog
            danger
            title={`Delete ${name}?`}
            confirmLabel="Delete"
            onConfirm={() => remove.mutate(item.id)}
            trigger={
              <Button variant="ghost" size="icon" disabled={busy} aria-label={`Delete ${name}`}>
                <Trash2 aria-hidden />
              </Button>
            }
          >
            This can&apos;t be undone. To keep the text but not use it, choose Leave out instead.
          </ConfirmDialog>
        </div>
      )}
    </li>
  );
}
