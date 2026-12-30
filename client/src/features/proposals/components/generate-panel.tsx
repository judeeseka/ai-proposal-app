"use client";

import { LoaderCircle, Sparkles } from "lucide-react";
import { Card } from "@/components/common/card";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { FormError } from "@/components/common/form-error";
import { Notice } from "@/components/common/notice";
import { Button } from "@/components/ui/button";
import type { Proposal } from "../types";
import { needsDecision, sectionLabels } from "../utils";

type Props = { proposal: Proposal; starting: boolean; saving: boolean; error: unknown; onGenerate: (replace: boolean) => void };

export function GeneratePanel({ proposal, starting, saving, error, onGenerate }: Props) {
  const { run, sections, materials } = proposal;
  const running = run?.status === "running";
  const undecided = materials.filter(needsDecision).length;
  const hasDraft = sections.length > 0;
  const failed = run?.status === "failed" && run.section === null;
  const outdated = sections.some((section) => section.outdated);
  const edited = sections.filter((section) => section.edited).map(({ kind }) => sectionLabels[kind]);
  const label = hasDraft ? "Generate again" : failed ? "Try again" : "Generate draft";

  const button = (onClick?: () => void) => (
    <Button
      variant={hasDraft ? "secondary" : "dark"}
      className="justify-self-start"
      disabled={starting || saving || running || undecided > 0}
      onClick={onClick}
    >
      <Sparkles aria-hidden />
      {label}
    </Button>
  );

  return (
    <Card title="Generate" description="Claude writes the text. Timeline and pricing always come from your intake.">
      {/* Stays mounted so screen readers announce each change. */}
      <div role="status" className="empty:hidden">
        {running && run.section ? (
          <p>Rewriting {sectionLabels[run.section].toLowerCase()}. The rest of the draft stays as it is.</p>
        ) : running || starting ? (
          <p className="flex items-start gap-2">
            <LoaderCircle aria-hidden className="mt-0.5 size-4 shrink-0 animate-spin text-accent" />
            Writing the draft. This can take up to 90 seconds, and you can leave this page.
          </p>
        ) : undecided > 0 ? (
          <Notice>
            {undecided === 1 ? "One item needs" : `${undecided} items need`} your decision under Supporting material.
            Keep or leave out each one, then generate.
          </Notice>
        ) : run?.status === "needs_review" ? (
          <p>All material is decided. You can generate now.</p>
        ) : outdated && !failed ? (
          <Notice>The intake or material changed after some of this text was written. Check the sections marked below.</Notice>
        ) : run?.status === "succeeded" && !run.section ? (
          <p className="text-ink-muted">The draft is ready. Read it carefully before you use it.</p>
        ) : null}
      </div>
      {failed && !starting && (
        <div role="alert" className="rounded-control border border-danger px-3 py-2 wrap-anywhere text-danger">
          {run.error}
          {hasDraft && " Your existing draft is unchanged."}
          {run.errorRef && <p className="mt-1 text-xs">Reference: {run.errorRef}</p>}
        </div>
      )}
      <FormError error={error} />
      {hasDraft ? (
        <ConfirmDialog
          title="Replace this draft?"
          confirmLabel="Replace draft"
          onConfirm={() => onGenerate(true)}
          trigger={button()}
        >
          All four sections will be written again. The current text is kept only if generation fails.
          {edited.length > 0 && ` You will lose your own edits to: ${edited.join(", ")}.`} To change one section, use
          Regenerate beside it instead.
        </ConfirmDialog>
      ) : (
        button(() => onGenerate(false))
      )}
    </Card>
  );
}
