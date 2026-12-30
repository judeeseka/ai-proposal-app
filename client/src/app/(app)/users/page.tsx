import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser, serverApi } from "@/lib/server";
import type { ListedUser } from "@/lib/types";
import { InviteForm } from "./InviteForm";
import { UserList } from "./UserList";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  const user = await getCurrentUser();
  // Express enforces this too; here it only avoids showing a broken page.
  if (user.role !== "approver") notFound();
  const { users } = await serverApi<{ users: ListedUser[] }>("/users");
  return (
    <>
      <h1>Users</h1>
      <InviteForm />
      <UserList users={users} currentUserId={user.id} />
    </>
  );
}
