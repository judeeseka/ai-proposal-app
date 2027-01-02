import { ClipboardCheck, FilePen, Plus, TriangleAlert, Users } from "lucide-react";
import Link from "next/link";
import { RoleGate } from "@/components/rbac/role-gate";
import { Button } from "@/components/ui/button";

/** Shortcuts to the pages people open most. */
export function QuickActions() {
  return (
    <nav aria-label="Quick actions" className="flex flex-wrap gap-2">
      <Button asChild variant="dark">
        <Link href="/dashboard/proposals/new">
          <Plus aria-hidden />
          New proposal
        </Link>
      </Button>
      <Button asChild variant="secondary">
        <Link href="/dashboard/proposals?status=draft">
          <FilePen aria-hidden />
          Drafts
        </Link>
      </Button>
      <RoleGate role="salesperson">
        <Button asChild variant="secondary">
          <Link href="/dashboard/activity?filter=failures">
            <TriangleAlert aria-hidden />
            Failures
          </Link>
        </Button>
      </RoleGate>
      <RoleGate role="approver">
        <Button asChild variant="secondary">
          <Link href="/dashboard/approvals">
            <ClipboardCheck aria-hidden />
            Review approvals
          </Link>
        </Button>
        <Button asChild variant="secondary">
          <Link href="/dashboard/users">
            <Users aria-hidden />
            Manage users
          </Link>
        </Button>
      </RoleGate>
    </nav>
  );
}
