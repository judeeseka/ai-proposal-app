import type { Metadata } from "next";
import { Logo } from "@/components/common/logo";
import { ClientReview } from "@/features/client-review";
import { ORGANIZATION_NAME } from "@/lib/organization";

export const metadata: Metadata = { title: { absolute: `Your proposal from ${ORGANIZATION_NAME}` } };

export default function ClientProposalPage() {
  return (
    <main className="mx-auto grid w-full max-w-[720px] gap-6 px-4 py-8 sm:py-12">
      <Logo name={ORGANIZATION_NAME} />
      <ClientReview />
    </main>
  );
}
