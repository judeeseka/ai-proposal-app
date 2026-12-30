import Link from "next/link";
import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/server";
import { LogoutButton } from "./LogoutButton";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  return (
    <>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header className="bar">
        <Link className="brand" href="/">
          Koya Talent Proposals
        </Link>
        <nav aria-label="Main">
          {user.role === "approver" && <Link href="/users">Users</Link>}
          <span className="muted">{user.name}</span>
          <LogoutButton />
        </nav>
      </header>
      <main id="content" className="page">
        {children}
      </main>
    </>
  );
}
