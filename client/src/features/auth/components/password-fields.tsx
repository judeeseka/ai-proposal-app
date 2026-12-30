"use client";

import type { Control } from "react-hook-form";
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import type { PasswordForm } from "../utils";

export function PasswordFields({ control }: { control: Control<PasswordForm> }) {
  return (
    <>
      <FormField
        control={control}
        name="password"
        render={({ field }) => (
          <FormItem>
            <FormLabel>New password</FormLabel>
            <FormControl describedBy>
              <Input type="password" autoComplete="new-password" {...field} />
            </FormControl>
            <FormDescription>At least 12 characters.</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="confirm"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Repeat new password</FormLabel>
            <FormControl>
              <Input type="password" autoComplete="new-password" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}
