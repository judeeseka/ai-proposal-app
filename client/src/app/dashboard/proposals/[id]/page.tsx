import type { Metadata } from "next";
import { ProposalView } from "@/features/proposals";

export const metadata: Metadata = { title: "Proposal" };

export default async function ProposalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // The key gives each proposal its own form.
  return <ProposalView key={id} id={id} />;
}
