"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Card } from "@/components/common/card";
import { FormError } from "@/components/common/form-error";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { useLeaveWarning } from "@/hooks/use-leave-warning";
import { useCurrentUser } from "@/providers/current-user-provider";
import { useCreateProposal, useReadNote } from "../hooks/use-proposal-mutations";
import type { NoteIntake } from "../types";
import { type IntakeField, type IntakeForm, intakeFormSchema, mergeNote, type Suggestions, toForm } from "../utils";
import { CallNote } from "./call-note";
import { IntakeFields } from "./intake-fields";

export function NewProposalForm() {
  const router = useRouter();
  const user = useCurrentUser();
  const create = useCreateProposal();
  const read = useReadNote();
  const [suggestions, setSuggestions] = useState<Suggestions>({});
  const form = useForm<IntakeForm>({
    resolver: zodResolver(intakeFormSchema),
    defaultValues: toForm({}),
  });
  // Stays busy while the next page opens, so a second click can't create a second proposal.
  const busy = create.isPending || create.isSuccess;
  useLeaveWarning(form.formState.isDirty && !busy);

  const fill = (name: IntakeField, value: string) =>
    form.setValue(name, value, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });

  /** Uses the values as they are now, because people can type while the note is read. */
  const applyNote = (intake: NoteIntake) => {
    const { filled, differing } = mergeNote(form.getValues(), intake);
    for (const { name, value } of filled) fill(name, value);
    setSuggestions(differing);
  };

  const choose = (name: IntakeField, useNote: boolean) => {
    const value = suggestions[name];
    if (useNote && value) fill(name, value);
    setSuggestions((waiting) => ({ ...waiting, [name]: undefined }));
    // The buttons are gone, so the keyboard continues from the field.
    form.setFocus(name);
  };

  return (
    <Form {...form}>
      <div className="grid max-w-3xl gap-6">
        <CallNote
          read={read}
          control={form.control}
          choices={Object.values(suggestions).filter(Boolean).length}
          disabled={busy}
          onRead={applyNote}
        />
        <form
          noValidate
          onSubmit={form.handleSubmit((values) =>
            create.mutate(values, { onSuccess: ({ id }) => router.push(`/dashboard/proposals/${id}`) }),
          )}
        >
          <Card title="Intake" description="Save at any point. Every field is needed before Claude writes the draft.">
            <IntakeFields
              control={form.control}
              salesperson={user.name}
              suggestions={suggestions}
              onChoose={choose}
            />
            <FormError error={create.error} />
            <Button type="submit" variant="dark" className="justify-self-start" disabled={busy || read.isPending}>
              {busy ? "Saving…" : "Save and continue"}
            </Button>
          </Card>
        </form>
      </div>
    </Form>
  );
}
