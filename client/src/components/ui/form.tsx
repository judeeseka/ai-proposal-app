"use client";

import { Slot } from "radix-ui";
import { type ComponentProps, createContext, useContext, useId } from "react";
import {
  Controller,
  type ControllerProps,
  type FieldPath,
  type FieldValues,
  FormProvider,
  useFormContext,
  useFormState,
} from "react-hook-form";
import { cn } from "@/lib/utils";
import { Label } from "./label";

export const Form = FormProvider;

const FieldContext = createContext<string | null>(null);
const ItemContext = createContext<string | null>(null);

export function FormField<TValues extends FieldValues, TName extends FieldPath<TValues>>(
  props: ControllerProps<TValues, TName>,
) {
  return (
    <FieldContext value={props.name}>
      <Controller {...props} />
    </FieldContext>
  );
}

function useFormField() {
  const name = useContext(FieldContext);
  const id = useContext(ItemContext);
  if (!name || !id) throw new Error("Form parts must be inside FormField and FormItem");
  const { getFieldState } = useFormContext();
  const { error } = getFieldState(name, useFormState({ name }));
  return { error, controlId: `${id}-control`, descriptionId: `${id}-description`, messageId: `${id}-message` };
}

export function FormItem({ className, ...props }: ComponentProps<"div">) {
  return (
    <ItemContext value={useId()}>
      <div className={cn("grid gap-1.5", className)} {...props} />
    </ItemContext>
  );
}

export function FormLabel(props: ComponentProps<typeof Label>) {
  return <Label htmlFor={useFormField().controlId} {...props} />;
}

export function FormControl({ describedBy, ...props }: ComponentProps<typeof Slot.Root> & { describedBy?: boolean }) {
  const { error, controlId, descriptionId, messageId } = useFormField();
  const description = [describedBy && descriptionId, error && messageId].filter(Boolean).join(" ");
  return <Slot.Root id={controlId} aria-describedby={description || undefined} aria-invalid={!!error} {...props} />;
}

/** Set describedBy on the matching FormControl so screen readers read this out. */
export function FormDescription({ className, ...props }: ComponentProps<"p">) {
  return <p id={useFormField().descriptionId} className={cn("text-[13px] text-ink-muted", className)} {...props} />;
}

export function FormMessage() {
  const { error, messageId } = useFormField();
  if (!error?.message) return null;
  return (
    <p id={messageId} className="text-[13px] text-danger">
      {error.message}
    </p>
  );
}
