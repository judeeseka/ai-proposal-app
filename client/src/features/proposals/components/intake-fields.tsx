"use client";

import type { Control } from "react-hook-form";
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { type IntakeForm, intakeFields, needHints } from "../utils";

export function IntakeFields({ control, disabled }: { control: Control<IntakeForm>; disabled?: boolean }) {
  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-4 sm:grid-cols-2">
      <legend className="sr-only">Intake</legend>
      {intakeFields.map(({ name, label, type, need }) => (
        <FormField
          key={name}
          control={control}
          name={name}
          render={({ field }) => (
            <FormItem className={type === "area" ? "sm:col-span-2" : "content-start"}>
              <FormLabel>{label}</FormLabel>
              <FormControl describedBy>
                {type === "area" ? <Textarea {...field} /> : <Input type={type} autoComplete="off" {...field} />}
              </FormControl>
              <FormDescription>{needHints[need]}</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
      ))}
    </fieldset>
  );
}
