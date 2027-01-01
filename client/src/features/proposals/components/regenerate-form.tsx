"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/common/form-error";
import { Notice } from "@/components/common/notice";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { useRegenerateSection } from "../hooks/use-proposal-mutations";
import type { SectionKind } from "../types";
import { instructionFormSchema, sectionLabels } from "../utils";

type Props = {
  proposalId: string;
  kind: SectionKind;
  instruction: string;
  disabled: boolean;
  undecided: boolean;
  onBefore: () => Promise<boolean>;
  onClose: () => void;
};

export function RegenerateForm({ proposalId, kind, instruction, disabled, undecided, onBefore, onClose }: Props) {
  const regenerate = useRegenerateSection(proposalId, kind);
  const form = useForm({ resolver: zodResolver(instructionFormSchema), defaultValues: { instruction } });
  const busy = form.formState.isSubmitting || regenerate.isPending;

  const submit = form.handleSubmit(async (values) => {
    if (await onBefore()) regenerate.mutate(values.instruction, { onSuccess: onClose });
  });

  return (
    <Form {...form}>
      <form noValidate className="grid min-w-0 gap-3 rounded-control border border-line p-3" onSubmit={submit}>
        <FormField
          control={form.control}
          name="instruction"
          render={({ field }) => (
            <FormItem>
              <FormLabel>What should change in {sectionLabels[kind].toLowerCase()}?</FormLabel>
              <FormControl describedBy>
                <Textarea autoFocus className="min-h-20" {...field} />
              </FormControl>
              <FormDescription>
                Optional. You can add detail, but the intake wins if they disagree, and prices and dates belong there. You
                compare the result before anything changes.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        {undecided && <Notice>Some supporting material needs your decision first.</Notice>}
        <FormError error={regenerate.error} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={disabled || busy}>
            {busy ? "Starting…" : "Regenerate section"}
          </Button>
          <Button variant="ghost" type="button" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}
