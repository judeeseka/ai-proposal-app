import Link from "next/link";
import { getCurrentUser } from "@/lib/server";

export default async function HomePage() {
  const user = await getCurrentUser();
  return (
    <>
      <h1>Proposals</h1>
      <p>Proposals will appear here once the intake form is ready.</p>
      {user.role === "approver" && (
        <p>
          <Link href="/users">Invite your team</Link>
        </p>
      )}
    </>
  );
}
