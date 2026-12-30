import type { Metadata } from "next";
import { PageHeading } from "@/components/common/page-heading";
import { InviteUserDialog, UserList } from "@/features/users";
import { requireRole } from "@/lib/server";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  await requireRole("approver");
  return (
    <>
      <PageHeading
        title="Users"
        description="Invite people and manage who can sign in."
        actions={<InviteUserDialog />}
      />
      <UserList />
    </>
  );
}
