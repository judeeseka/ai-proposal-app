import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { roleNames } from "@/types/user";
import type { User } from "../types";
import { UserActions } from "./user-actions";
import { UserIdentity } from "./user-identity";
import { UserStatus } from "./user-status";

export function UserTable({ users }: { users: User[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>User</TableHead>
          <TableHead>Role</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {users.map((user) => (
          <TableRow key={user.id}>
            <TableCell>
              <UserIdentity user={user} />
            </TableCell>
            <TableCell>{roleNames[user.role]}</TableCell>
            <TableCell>
              <UserStatus user={user} />
            </TableCell>
            <TableCell>
              <UserActions user={user} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
