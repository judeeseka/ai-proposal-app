import type { Metadata } from "next";
import { AuthPage } from "@/components/wrappers/auth-page";
import { LoginForm } from "@/features/auth";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <AuthPage title="Sign in">
      <LoginForm />
      <p className="text-ink-muted">Forgotten your password? Ask an approver for a reset link.</p>
    </AuthPage>
  );
}
