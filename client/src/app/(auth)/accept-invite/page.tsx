import type { Metadata } from "next";
import { AuthPage } from "@/components/wrappers/auth-page";
import { SetPasswordForm } from "@/features/auth";

export const metadata: Metadata = { title: "Accept your invite" };

export default function AcceptInvitePage() {
  return (
    <AuthPage title="Accept your invite">
      <SetPasswordForm />
    </AuthPage>
  );
}
