"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/common/form-error";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { useLeaveWarning } from "@/hooks/use-leave-warning";
import { contentFormSchema } from "../utils";

type Props = {
  label: string;
  content: string;
  max: number;
  saving: boolean;
  error: unknown;
  disabled: boolean;
  onSave: (content: string) => void;
  onClose: () => void;
};

/** Edits one part of the draft, whether Claude wrote it or it comes from the intake. */
export function TextForm({ label, content, max, saving, error, disabled, onSave, onClose }: Props) {
  const form = useForm({ resolver: zodResolver(contentFormSchema(max)), defaultValues: { content } });
  const { isDirty } = form.formState;
  useLeaveWarning(isDirty);

  return (
    <Form {...form}>
      <form noValidate className="grid min-w-0 gap-3" onSubmit={form.handleSubmit((values) => onSave(values.content))}>
        <FormField
          control={form.control}
          name="content"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Edit {label.toLowerCase()}</FormLabel>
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
        <FormError error={error} />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={disabled || saving}>
            {saving ? "Saving…" : "Save section"}
          </Button>
          <Button variant="ghost" type="button" disabled={saving} onClick={onClose}>
            {isDirty ? "Discard changes" : "Cancel"}
          </Button>
          {isDirty && <span className="text-[13px] text-ink-muted">Unsaved changes</span>}
        </div>
      </form>
    </Form>
  );
}
