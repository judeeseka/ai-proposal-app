"use client";

import type { Control } from "react-hook-form";
import { PasswordInput } from "@/components/common/password-input";
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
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
              <PasswordInput autoComplete="new-password" {...field} />
            </FormControl>
            <FormDescription>At least 8 characters.</FormDescription>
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
              <PasswordInput autoComplete="new-password" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}
