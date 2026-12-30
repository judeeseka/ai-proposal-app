import type { Metadata } from "next";
import { AuthPage } from "@/components/wrappers/auth-page";
import { SetPasswordForm } from "@/features/auth";

export const metadata: Metadata = { title: "Reset your password" };

export default function ResetPasswordPage() {
  return (
    <AuthPage title="Reset your password">
      <SetPasswordForm />
    </AuthPage>
  );
}
