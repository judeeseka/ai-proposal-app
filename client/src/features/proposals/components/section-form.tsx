"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/common/form-error";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { useLeaveWarning } from "@/hooks/use-leave-warning";
import { useUpdateSection } from "../hooks/use-proposal-mutations";
import type { Section } from "../types";
import { sectionFormSchema, sectionLabels } from "../utils";

type Props = { proposalId: string; section: Section; disabled: boolean; onClose: () => void };

export function SectionForm({ proposalId, section, disabled, onClose }: Props) {
  // Fixed when editing starts, so a change made elsewhere is refused instead of overwritten.
  const [revision] = useState(section.revision);
  const save = useUpdateSection(proposalId, section.kind);
  const form = useForm({ resolver: zodResolver(sectionFormSchema), defaultValues: { content: section.content } });
  const { isDirty } = form.formState;
  useLeaveWarning(isDirty);

  return (
    <Form {...form}>
      <form
        noValidate
        className="grid min-w-0 gap-3"
        onSubmit={form.handleSubmit(({ content }) => save.mutate({ content, revision }, { onSuccess: onClose }))}
      >
        <FormField
          control={form.control}
          name="content"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Edit {sectionLabels[section.kind].toLowerCase()}</FormLabel>
              <FormControl describedBy>
                <Textarea autoFocus className="max-h-none min-h-40" {...field} />
              </FormControl>
              <FormDescription>
                Leave a blank line between paragraphs. Start a line with “- ” for a bullet.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormError error={save.error} />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={disabled || save.isPending}>
            {save.isPending ? "Saving…" : "Save section"}
          </Button>
          <Button variant="ghost" type="button" disabled={save.isPending} onClick={onClose}>
            {isDirty ? "Discard changes" : "Cancel"}
          </Button>
          {isDirty && <span className="text-[13px] text-ink-muted">Unsaved changes</span>}
        </div>
      </form>
    </Form>
  );
}
