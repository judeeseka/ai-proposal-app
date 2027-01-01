"use client";

import { LoaderCircle, Pencil, Sparkles } from "lucide-react";
import { useState } from "react";
import { Notice } from "@/components/common/notice";
import { Button } from "@/components/ui/button";
import type { Proposal, Section } from "../types";
import { needsDecision, sectionLabels } from "../utils";
import { useCheckWarning } from "../hooks/use-proposal-mutations";
import { CheckButton } from "./check-button";
import { RegenerateForm } from "./regenerate-form";
import { SectionForm } from "./section-form";
import { SectionText } from "./section-text";
import { TextChoice } from "./text-choice";

type Props = {
  proposal: Proposal;
  section: Section;
  disabled: boolean;
  /** Resolves to false if the intake can't be used yet. */
  onBeforeRegenerate: () => Promise<boolean>;
  /** Submitting locks the page, so the editor has to know about open text. */
  onEditing: (editing: boolean) => void;
};

/** One section of the draft, with everything its owner can do to it. */
export function SectionPanel({ proposal, section, disabled, onBeforeRegenerate, onEditing }: Props) {
  const [mode, setMode] = useState<"read" | "edit" | "regenerate">("read");
  const { id, run, materials } = proposal;
  const { kind, content, warnings, outdated } = section;
  const label = sectionLabels[kind];
  const ownRun = run?.section === kind ? run : null;
  const running = ownRun?.status === "running";
  const check = useCheckWarning(id, kind);
  const settle = (warning: string | null) => check.mutate({ warning, revision: section.revision });
  const cantCheck = disabled || check.isPending;
  const choosing = section.candidateContent !== null;
  const undecided = materials.some(needsDecision);
  const close = () => {
    setMode("read");
    onEditing(false);
  };
  const edit = () => {
    setMode("edit");
    onEditing(true);
  };

  if (mode === "edit") return <SectionForm proposalId={id} section={section} disabled={disabled} onClose={close} />;

  return (
    <div className="@container grid min-w-0 gap-3">
      {outdated && (
        <Notice>
          The intake or material changed after this was written. Regenerate or edit it, or mark it as checked if it is
          still right.
          {!choosing && (
            <div>
              <CheckButton about={`${label} is still right`} disabled={cantCheck} onCheck={() => settle(null)} />
            </div>
          )}
        </Notice>
      )}
      {!choosing ? (
        <SectionText content={content} warnings={warnings} disabled={cantCheck} onCheck={settle} />
      ) : (
        <TextChoice proposalId={id} section={section} disabled={disabled} />
      )}
      <div role="status" className="empty:hidden">
        {running && (
          <p className="flex items-start gap-2">
            <LoaderCircle aria-hidden className="mt-0.5 size-4 shrink-0 animate-spin text-accent" />
            Writing new text. The current text stays until you choose.
          </p>
        )}
      </div>
      {ownRun?.status === "failed" && (
        <div role="alert" className="rounded-control border border-danger px-3 py-2 wrap-anywhere text-danger">
          {ownRun.error} Your current text is unchanged.
          {ownRun.errorRef && <p className="mt-1 text-xs">Reference: {ownRun.errorRef}</p>}
        </div>
      )}
      {mode === "regenerate" ? (
        <RegenerateForm
          proposalId={id}
          kind={kind}
          // A run that didn't finish keeps its instruction for the next try.
          instruction={(ownRun?.status !== "succeeded" && ownRun?.instruction) || ""}
          disabled={disabled || undecided}
          undecided={undecided}
          onBefore={onBeforeRegenerate}
          onClose={close}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          {!choosing && (
            <Button variant="secondary" disabled={disabled} aria-label={`Edit ${label}`} onClick={edit}>
              <Pencil aria-hidden />
              Edit
            </Button>
          )}
          <Button
            variant="secondary"
            disabled={disabled}
            aria-label={`Regenerate ${label}`}
            onClick={() => setMode("regenerate")}
          >
            <Sparkles aria-hidden />
            Regenerate
          </Button>
        </div>
      )}
    </div>
  );
}
