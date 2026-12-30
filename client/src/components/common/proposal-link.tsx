import Link from "next/link";
import { InitialAvatar } from "./initial-avatar";

type Props = { proposal: { id: string; companyName: string | null; clientName: string | null } };

/** The first column of the table and the top of each card. */
export function ProposalLink({ proposal: { id, companyName, clientName } }: Props) {
  const name = companyName ?? "Untitled proposal";
  return (
    <div className="flex min-w-0 items-center gap-3">
      <InitialAvatar name={name} />
      <div className="min-w-0">
        <Link href={`/dashboard/proposals/${id}`} className="font-medium wrap-anywhere hover:underline">
          {name}
        </Link>
        <p className="text-xs wrap-anywhere text-ink-muted">{clientName ?? "No client name yet"}</p>
      </div>
    </div>
  );
}
