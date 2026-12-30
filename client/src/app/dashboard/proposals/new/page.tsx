import type { Metadata } from "next";
import { PageHeading } from "@/components/common/page-heading";
import { NewProposalForm } from "@/features/proposals";

export const metadata: Metadata = { title: "New proposal" };

export default function NewProposalPage() {
  return (
    <>
      <PageHeading title="New proposal" description="Start with what you learned on the call." />
      <NewProposalForm />
    </>
  );
}
