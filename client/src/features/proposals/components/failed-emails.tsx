import { Mail } from "lucide-react";
import { Card } from "@/components/common/card";
import { Button } from "@/components/ui/button";
import { useResendEmails } from "../hooks/use-proposal-mutations";
import type { FailedEmail } from "../types";

/** Approval emails that didn't go out. The submission or decision itself is saved (FR-17a). */
export function FailedEmails({ proposalId, emails }: { proposalId: string; emails: FailedEmail[] }) {
  const resend = useResendEmails(proposalId);
  const one = emails.length === 1;
  return (
    <Card
      title={one ? "An email didn't send" : `${emails.length} emails didn't send`}
      description="Your change is saved. Only the people listed here are emailed again."
    >
      <ul className="grid gap-3">
        {emails.map(({ id, name, error, errorRef }) => (
          <li key={id} className="rounded-control border border-danger px-3 py-2 wrap-anywhere text-danger">
            <p className="font-medium">To {name}</p>
            <p>{error ?? "Sending was interrupted. The message may still arrive."}</p>
            {errorRef && <p className="mt-1 text-xs">Reference: {errorRef}</p>}
          </li>
        ))}
      </ul>
      <Button
        variant="secondary"
        className="justify-self-start"
        disabled={resend.isPending}
        onClick={() => resend.mutate()}
      >
        <Mail aria-hidden />
        {resend.isPending ? "Sending…" : one ? "Resend email" : "Resend emails"}
      </Button>
    </Card>
  );
}
