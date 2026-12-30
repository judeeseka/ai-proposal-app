import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="narrow">
      <p className="brand">Koya Talent Proposals</p>
      <h1>Sign in</h1>
      <LoginForm />
      <p className="muted">Forgotten your password? Ask an approver for a reset link.</p>
    </main>
  );
}
