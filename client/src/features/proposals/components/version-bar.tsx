"use client";

import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDay } from "@/lib/format-date";
import { useCreateVersion } from "../hooks/use-proposal-mutations";
import type { Proposal } from "../types";

/** Opens older versions, and starts a new one from a finished proposal (FR-18). */
export function VersionBar({ proposal }: { proposal: Proposal }) {
  const router = useRouter();
  const create = useCreateVersion(proposal.id);
  const { version, versions, canRevise, isLatest } = proposal;
  const latest = versions[0]?.versionNumber;
  if (versions.length < 2 && !canRevise) return null;

  const open = (value: string) =>
    router.push(`/dashboard/proposals/${proposal.id}${value === String(latest) ? "" : `?version=${value}`}`);

  return (
    <div className="flex flex-wrap items-center gap-3">
      {versions.length > 1 && (
        <div className="w-full sm:w-64">
          <Select value={String(version.versionNumber)} onValueChange={open}>
            <SelectTrigger aria-label="Version">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {versions.map(({ versionNumber, createdAt }) => (
                <SelectItem key={versionNumber} value={String(versionNumber)}>
                  Version {versionNumber} · {formatDay(createdAt)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {!isLatest && <p className="text-ink-muted">You&apos;re reading an older version. It can&apos;t be changed.</p>}
      {canRevise && (
        <ConfirmDialog
          title="Create a new version?"
          confirmLabel="Create version"
          onConfirm={() => create.mutate()}
          trigger={
            <Button variant="secondary" disabled={create.isPending}>
              {create.isPending ? "Creating…" : "Create new version"}
            </Button>
          }
        >
          You&apos;ll edit a copy, which needs approval again. Version {version.versionNumber} stays as it is, but any
          link the client has stops working straight away.
        </ConfirmDialog>
      )}
    </div>
  );
}
