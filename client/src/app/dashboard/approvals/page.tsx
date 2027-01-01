import type { Metadata } from "next";
import { PageHeading } from "@/components/common/page-heading";
import { ApprovalList } from "@/features/approvals";
import { requireRole } from "@/lib/server";

export const metadata: Metadata = { title: "Approvals" };

export default async function ApprovalsPage() {
  await requireRole("approver");
  return (
    <>
      <PageHeading title="Approvals" description="Proposals waiting for a decision. The ones you were asked about come first." />
      <ApprovalList />
    </>
  );
}
