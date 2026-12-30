import { SearchX } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto grid max-w-md justify-items-center gap-4 px-4 py-10">
      <EmptyState icon={SearchX} title="We couldn't find that page">
        It may have moved, or you may not have access to it.
      </EmptyState>
      <Button asChild variant="secondary">
        <Link href="/dashboard/proposals">Go to proposals</Link>
      </Button>
    </main>
  );
}
