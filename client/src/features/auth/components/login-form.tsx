"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/common/form-error";
import { PasswordInput } from "@/components/common/password-input";
import { WakingNotice } from "@/components/common/waking-notice";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useLogin } from "../hooks/use-auth-mutations";
import { type LoginForm as LoginValues, loginFormSchema } from "../utils";

export function LoginForm() {
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: "", password: "" },
  });
  const login = useLogin();
  // Stays busy after success, until the next page has loaded.
  const busy = login.isPending || login.isSuccess;

  // method="post" keeps the password out of the address bar if the form is submitted before scripts load.
  return (
    <Form {...form}>
      <form method="post" noValidate className="grid gap-4" onSubmit={form.handleSubmit((v) => login.mutate(v))}>
        <FormError error={login.error} />
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input type="email" autoComplete="username" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Password</FormLabel>
              <FormControl>
                <PasswordInput autoComplete="current-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <WakingNotice pending={busy} />
        <Button type="submit" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </Form>
  );
}
