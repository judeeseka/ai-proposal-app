import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeading } from "@/components/common/page-heading";
import { ProposalList } from "@/features/proposals";

export const metadata: Metadata = { title: "Proposals" };

export default function ProposalsPage() {
  return (
    <>
      <PageHeading title="Proposals" description="Draft, approve and send client proposals." />
      <Suspense>
        <ProposalList />
      </Suspense>
    </>
  );
}
