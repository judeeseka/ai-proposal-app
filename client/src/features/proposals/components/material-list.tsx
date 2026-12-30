"use client";

import { Card } from "@/components/common/card";
import type { Proposal } from "../types";
import { MAX_ITEMS } from "../utils";
import { AddMaterial } from "./add-material";
import { MaterialItem } from "./material-item";

type Props = { proposal: Pick<Proposal, "id" | "materials" | "canEdit">; disabled?: boolean };

export function MaterialList({ proposal: { id, materials, canEdit }, disabled = false }: Props) {
  return (
    <Card
      title="Supporting material"
      description="Optional notes, emails or documents. Each one is checked against this client before it is used."
    >
      {materials.length > 0 ? (
        <ul className="divide-y divide-line">
          {materials.map((item) => (
            <MaterialItem key={item.id} proposalId={id} item={item} canEdit={canEdit} disabled={disabled} />
          ))}
        </ul>
      ) : (
        !canEdit && <p className="text-ink-muted">None added.</p>
      )}
      {canEdit &&
        (materials.length < MAX_ITEMS ? (
          <AddMaterial proposalId={id} disabled={disabled} />
        ) : (
          <p className="text-[13px] text-ink-muted">That&apos;s the limit of {MAX_ITEMS} items. Delete one to add another.</p>
        ))}
    </Card>
  );
}
