import { roleNames } from "@/types/user";
import type { User } from "../types";
import { UserActions } from "./user-actions";
import { UserIdentity } from "./user-identity";
import { UserStatus } from "./user-status";

/** The small-screen form of the users table. */
export function UserCards({ users }: { users: User[] }) {
  return (
    <ul className="divide-y divide-line">
      {users.map((user) => (
        <li key={user.id} className="grid gap-3 p-4">
          <UserIdentity user={user} />
          <div className="flex flex-wrap items-start justify-between gap-2">
            <UserStatus user={user} />
            <span className="text-ink-muted">{roleNames[user.role]}</span>
          </div>
          <UserActions user={user} />
        </li>
      ))}
    </ul>
  );
}
