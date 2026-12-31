import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeading } from "@/components/common/page-heading";
import { ActivityList } from "@/features/activity";
import { getCurrentUser } from "@/lib/server";

export const metadata: Metadata = { title: "Activity" };

export default async function ActivityPage() {
  const { role } = await getCurrentUser();
  return (
    <>
      <PageHeading
        title="Activity"
        description={role === "approver" ? "What everyone did, newest first." : "What happened to your proposals, newest first."}
      />
      <Suspense>
        <ActivityList />
      </Suspense>
    </>
  );
}
