"use client";

import { LoaderCircle } from "lucide-react";
import { type Control, useWatch } from "react-hook-form";
import { Card } from "@/components/common/card";
import type { useReadNote } from "../hooks/use-proposal-mutations";
import type { NoteIntake } from "../types";
import { findEmptyFields, type IntakeForm } from "../utils";
import { TextOrFile } from "./text-or-file";

/** Follows the form, so a field leaves the list once it is filled in. */
function NoteResult({ control, choices }: { control: Control<IntakeForm>; choices: number }) {
  const empty = findEmptyFields(useWatch({ control }) as IntakeForm);
  return (
    <div className="grid gap-1">
      <p>The intake is filled in from your note. Check every field before you save.</p>
      {choices > 0 && (
        <p>
          {choices === 1 ? "One field already had" : `${choices} fields already had`} different text. Choose which to keep
          below. Saving keeps what is in the fields.
        </p>
      )}
      {empty.length > 0 && (
        <p>Still to fill in: {empty.map(({ label }) => label.toLowerCase()).join(", ")}.</p>
      )}
    </div>
  );
}

type Props = {
  read: ReturnType<typeof useReadNote>;
  control: Control<IntakeForm>;
  /** Fields waiting for a choice between two texts. */
  choices: number;
  disabled: boolean;
  onRead: (intake: NoteIntake) => void;
};

/** Fills the intake from notes the salesperson already has. Typing it all in still works (FR-5c). */
export function CallNote({ read, control, choices, disabled, onRead }: Props) {
  const isText = typeof read.variables === "string";
  return (
    <Card
      title="Start from a call note"
      description="Optional. Claude copies the details into the intake below. The note itself isn't saved."
    >
      <TextOrFile
        disabled={disabled || read.isPending}
        paste={{ pending: read.isPending && isText, error: isText ? read.error : null, action: "Fill in from text", busyLabel: "Reading…" }}
        upload={{ pending: read.isPending && !isText, error: isText ? null : read.error, busyLabel: "Reading…" }}
        onText={(text, clear) =>
          read.mutate(text, {
            onSuccess: (intake) => {
              clear();
              onRead(intake);
            },
          })
        }
        onFile={(file) => read.mutate(file, { onSuccess: onRead })}
        onChoose={read.reset}
      />
      {/* Stays mounted so screen readers announce each change. */}
      <div role="status" className="empty:hidden">
        {read.isPending ? (
          <p className="flex items-start gap-2">
            <LoaderCircle aria-hidden className="mt-0.5 size-4 shrink-0 animate-spin text-accent" />
            Reading your note. This can take up to a minute.
          </p>
        ) : read.isSuccess ? (
          <NoteResult control={control} choices={choices} />
        ) : null}
      </div>
    </Card>
  );
}
