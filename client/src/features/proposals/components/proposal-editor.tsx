"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Card } from "@/components/common/card";
import { FormError } from "@/components/common/form-error";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { useLeaveWarning } from "@/hooks/use-leave-warning";
import { useGenerateDraft, useSubmitProposal, useUpdateIntake } from "../hooks/use-proposal-mutations";
import type { Proposal, SectionKind, Term } from "../types";
import { findEmptyFields, type IntakeForm, intakeFormSchema, termFields, toForm } from "../utils";
import { DraftView } from "./draft-view";
import { GeneratePanel } from "./generate-panel";
import { IntakeFields } from "./intake-fields";
import { MaterialList } from "./material-list";
import { SectionPanel } from "./section-panel";
import { SubmitPanel } from "./submit-panel";
import { TermPanel } from "./term-panel";

export function ProposalEditor({ proposal }: { proposal: Proposal }) {
  const save = useUpdateIntake(proposal.id);
  const generate = useGenerateDraft(proposal.id);
  const submitForApproval = useSubmitProposal(proposal.id);
  const [editing, setEditing] = useState<(SectionKind | Term)[]>([]);
  const form = useForm<IntakeForm>({
    resolver: zodResolver(intakeFormSchema),
    defaultValues: toForm(proposal.version),
  });
  const { isDirty, dirtyFields } = form.formState;
  useLeaveWarning(isDirty);
  const locked = proposal.run?.status === "running" || generate.isPending || submitForApproval.isPending;

  /** Marks the values as saved, keeping anything typed since. */
  const saveIntake = (values: IntakeForm) =>
    save.mutateAsync(values).then(() => form.reset(values, { keepValues: true }));

  const submit = form.handleSubmit((values) =>
    saveIntake(values).then(
      () => toast.success("Intake saved."),
      () => undefined, // Shown by FormError.
    ),
  );

  /** Claude reads the saved intake, so it must be complete and saved first. Gaps are marked on the form (FR-8). */
  const prepareIntake = async () => {
    let ready = false;
    await form.handleSubmit(async (values) => {
      const empty = findEmptyFields(values);
      for (const { name, label } of empty) {
        form.setError(name, { message: `NEEDS INPUT: add the ${label.toLowerCase()}.` });
      }
      if (empty[0]) {
        form.setFocus(empty[0].name);
        toast.error("Fill in the marked intake fields first. Claude writes only from what they say.");
        return;
      }
      try {
        if (isDirty) await saveIntake(values);
        ready = true;
      } catch {
        // Shown by FormError.
      }
    })();
    return ready;
  };

  const markEditing = (part: SectionKind | Term) => (open: boolean) =>
    setEditing((parts) => [...parts.filter((item) => item !== part), ...(open ? [part] : [])]);

  const start = async (replace: boolean) => {
    if (await prepareIntake()) generate.mutate(replace);
  };

  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <div className="grid min-w-0 gap-6">
        <Form {...form}>
          <form noValidate onSubmit={submit}>
            <Card title="Intake" description="Every field is needed before Claude writes the draft.">
              <IntakeFields control={form.control} salesperson={proposal.ownerName} disabled={locked} />
              <FormError error={save.error} />
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" variant="secondary" disabled={locked || save.isPending || !isDirty}>
                  {save.isPending ? "Saving…" : "Save intake"}
                </Button>
                {isDirty && <span className="text-[13px] text-ink-muted">Unsaved changes</span>}
              </div>
            </Card>
          </form>
        </Form>
        <MaterialList proposal={proposal} disabled={locked} />
      </div>
      <div className="grid min-w-0 gap-6">
        <GeneratePanel
          proposal={proposal}
          starting={generate.isPending}
          saving={save.isPending}
          error={generate.error}
          onGenerate={start}
        />
        <SubmitPanel
          proposal={proposal}
          disabled={locked || save.isPending}
          unsaved={isDirty || editing.length > 0}
          submitting={submitForApproval.isPending}
          onSubmit={(approverId) => submitForApproval.mutate(approverId)}
        />
        <DraftView
          proposal={proposal}
          renderSection={(section) => (
            <SectionPanel
              proposal={proposal}
              section={section}
              disabled={locked || save.isPending}
              onBeforeRegenerate={prepareIntake}
              onEditing={markEditing(section.kind)}
            />
          )}
          renderTerm={(term, content) => (
            <TermPanel
              proposalId={proposal.id}
              term={term}
              content={content}
              disabled={locked || save.isPending}
              unsavedIntake={!!dirtyFields[termFields[term]]}
              onEditing={markEditing(term)}
              // The form keeps its own copy, which would otherwise bring the old text back.
              onSaved={(text) => form.resetField(termFields[term], { defaultValue: text })}
            />
          )}
        />
      </div>
    </div>
  );
}
