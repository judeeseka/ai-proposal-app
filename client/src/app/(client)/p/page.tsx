import type { Metadata } from "next";
import { Logo } from "@/components/common/logo";
import { ClientReview } from "@/features/client-review";

export const metadata: Metadata = { title: { absolute: "Your proposal from Koya Talent" } };

export default function ClientProposalPage() {
  return (
    <main className="mx-auto grid w-full max-w-[720px] gap-6 px-4 py-8 sm:py-12">
      <Logo name="Koya Talent" />
      <ClientReview />
    </main>
  );
}
