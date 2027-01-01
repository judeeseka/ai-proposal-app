"use client";

import { useId, useSyncExternalStore } from "react";
import type { Control } from "react-hook-form";
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatCalendarDay, getToday } from "@/lib/format-date";
import { type IntakeField, type IntakeForm, intakeFields, type Suggestions } from "../utils";
import { NoteSuggestion } from "./note-suggestion";

/** Sits with the fields it is printed beside, but nobody can put another person's name on a proposal. */
function SalespersonName({ name }: { name: string }) {
  const id = useId();
  return (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={id}>Salesperson name</Label>
      <Input id={id} readOnly value={name} aria-describedby={`${id}-hint`} />
      <p id={`${id}-hint`} className="text-[13px] text-ink-muted">
        From your account.
      </p>
    </div>
  );
}

const subscribe = () => () => {};

/** Left out of the server render, because the server's day can differ from the visitor's. */
const useToday = () => useSyncExternalStore(subscribe, getToday, () => undefined);

type Props = {
  control: Control<IntakeForm>;
  salesperson: string;
  disabled?: boolean;
  /** Text from a call note that differs from what a field already holds. */
  suggestions?: Suggestions;
  onChoose?: (name: IntakeField, useNote: boolean) => void;
};

export function IntakeFields({ control, salesperson, disabled, suggestions = {}, onChoose }: Props) {
  const today = useToday();
  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-4 sm:grid-cols-2">
      <legend className="sr-only">Intake</legend>
      <SalespersonName name={salesperson} />
      {intakeFields.map(({ name, label, type, hint }) => {
        const suggestion = suggestions[name];
        return (
          <FormField
            key={name}
            control={control}
            name={name}
            render={({ field }) => (
              <FormItem className={type === "area" ? "sm:col-span-2" : "content-start"}>
                <FormLabel>{label}</FormLabel>
                <FormControl describedBy={!!hint}>
                  {type === "area" ? (
                    <Textarea {...field} />
                  ) : (
                    <Input type={type} max={type === "date" ? today : undefined} autoComplete="off" {...field} />
                  )}
                </FormControl>
                {hint && <FormDescription>{hint}</FormDescription>}
                <FormMessage />
                {suggestion && onChoose && (
                  <NoteSuggestion
                    label={label}
                    text={type === "date" ? formatCalendarDay(suggestion) : suggestion}
                    onChoose={(useNote) => onChoose(name, useNote)}
                  />
                )}
              </FormItem>
            )}
          />
        );
      })}
    </fieldset>
  );
}
