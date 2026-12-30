import { FileText } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeading } from "@/components/common/page-heading";

export const metadata: Metadata = { title: "Proposals" };

export default function ProposalsPage() {
  return (
    <>
      <PageHeading title="Proposals" description="Draft, approve and send client proposals." />
      <EmptyState icon={FileText} title="No proposals yet">
        Proposals will appear here once the intake form is ready.
      </EmptyState>
    </>
  );
}
