"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/common/form-error";
import { WakingNotice } from "@/components/common/waking-notice";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useLinkToken } from "@/hooks/use-link-token";
import { handleApiError } from "@/lib/handle-api-error";
import { passwordLinkQuery } from "../api/queries/password-link";
import { useSetPassword } from "../hooks/use-auth-mutations";
import { type PasswordForm, passwordFormSchema } from "../utils";
import { PasswordFields } from "./password-fields";

/** The server understood the request and said no, as it does for a link that was used or has expired. */
const isRefusal = (error: unknown) => (handleApiError(error).status ?? 500) < 500;

/** Used by both the invite and the reset page. */
export function SetPasswordForm() {
  const token = useLinkToken();
  const link = useQuery(passwordLinkQuery(token));
  const setPassword = useSetPassword();
  const form = useForm<PasswordForm>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: { password: "", confirm: "" },
  });

  if (setPassword.isSuccess) {
    return (
      <div role="status" className="grid gap-4">
        <p>Your password is set.</p>
        <Button asChild>
          <Link href="/login">Sign in</Link>
        </Button>
      </div>
    );
  }

  if (link.isError) {
    const refused = isRefusal(link.error);
    return (
      <div className="grid gap-4">
        <FormError error={link.error} hideReference={refused} />
        {!refused && (
          <Button variant="secondary" onClick={() => link.refetch()} disabled={link.isFetching}>
            Try again
          </Button>
        )}
      </div>
    );
  }

  if (!link.data) {
    return (
      <div className="grid gap-4">
        <span role="status" className="sr-only">
          Checking your link…
        </span>
        <WakingNotice />
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>
    );
  }

  return (
    <Form {...form}>
      <form
        method="post"
        noValidate
        className="grid gap-4"
        onSubmit={form.handleSubmit(({ password }) => setPassword.mutate({ token: token ?? "", password }))}
      >
        <p className="wrap-anywhere">Hi {link.data.name}. Choose a password for your account.</p>
        <FormError error={setPassword.error} hideReference={isRefusal(setPassword.error)} />
        <div className="grid gap-1.5">
          <Label htmlFor="account-email">Email</Label>
          <Input id="account-email" type="email" autoComplete="username" value={link.data.email} readOnly />
        </div>
        <PasswordFields control={form.control} />
        <WakingNotice pending={setPassword.isPending} />
        <Button type="submit" disabled={setPassword.isPending}>
          {setPassword.isPending ? "Saving…" : "Set password"}
        </Button>
      </form>
    </Form>
  );
}
