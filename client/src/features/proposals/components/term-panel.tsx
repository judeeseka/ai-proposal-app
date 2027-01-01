"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import { DraftText } from "@/components/common/draft-text";
import { Button } from "@/components/ui/button";
import { useUpdateTerm } from "../hooks/use-proposal-mutations";
import type { Term } from "../types";
import { MAX_TERM_CHARACTERS, missingTerm, termLabels } from "../utils";
import { TextForm } from "./text-form";

type Props = {
  proposalId: string;
  term: Term;
  content: string | null;
  disabled: boolean;
  /** The same value has changes on the intake form that aren't saved yet. */
  unsavedIntake: boolean;
  onEditing: (editing: boolean) => void;
  onSaved: (content: string) => void;
};

/** The timeline or pricing. It comes from the intake, so it can be edited but never regenerated (FR-7). */
export function TermPanel({ proposalId, term, content, disabled, unsavedIntake, onEditing, onSaved }: Props) {
  // Fixed when editing starts, so a change made elsewhere is refused instead of overwritten.
  const [start, setStart] = useState<{ previous: string | null } | null>(null);
  const save = useUpdateTerm(proposalId, term);
  const label = termLabels[term];
  const close = () => {
    setStart(null);
    save.reset();
    onEditing(false);
  };

  if (start) {
    return (
      <TextForm
        label={label}
        content={start.previous ?? ""}
        max={MAX_TERM_CHARACTERS}
        saving={save.isPending}
        error={save.error}
        disabled={disabled}
        onSave={(text) =>
          save.mutate(
            { content: text, previous: start.previous },
            {
              onSuccess: () => {
                onSaved(text);
                close();
              },
            },
          )
        }
        onClose={close}
      />
    );
  }

  return (
    <div className="grid min-w-0 gap-3">
      <DraftText content={content ?? missingTerm(term)} />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          disabled={disabled || unsavedIntake}
          aria-label={`Edit ${label}`}
          onClick={() => {
            setStart({ previous: content });
            onEditing(true);
          }}
        >
          <Pencil aria-hidden />
          Edit
        </Button>
        {unsavedIntake && (
          <span className="text-[13px] text-ink-muted">Save your changes to this field in the intake first.</span>
        )}
      </div>
    </div>
  );
}
