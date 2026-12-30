import type { Metadata } from "next";
import { SetPasswordForm } from "./SetPasswordForm";

export const metadata: Metadata = { title: "Set your password" };

export default function SetPasswordPage() {
  return (
    <main className="narrow">
      <p className="brand">Koya Talent Proposals</p>
      <h1>Set your password</h1>
      <SetPasswordForm />
    </main>
  );
}
