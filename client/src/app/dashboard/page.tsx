import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeading } from "@/components/common/page-heading";
import { OverviewView, QuickActions } from "@/features/overview";

export const metadata: Metadata = { title: "Overview" };

export default function OverviewPage() {
  return (
    <>
      <PageHeading title="Overview" description="What needs you now, and how proposals are doing." />
      <QuickActions />
      <Suspense>
        <OverviewView />
      </Suspense>
    </>
  );
}
