import { Card } from "@/components/common/card";
import { Button } from "@/components/ui/button";
import { formatDay } from "@/lib/format-date";
import type { ClientResponse } from "../types";
import { ResponseDialog } from "./response-dialog";

/** Asks for the client's answer, then shows it. Only one is accepted (FR-22). */
export function ResponsePanel({ response, token }: { response: ClientResponse | null; token: string }) {
  if (response) {
    const accepted = response.decision === "accepted";
    return (
      <Card title={accepted ? "You accepted this proposal" : "You declined this proposal"}>
        <div role="status" className="grid gap-2 wrap-anywhere">
          <p>
            {accepted
              ? "Thank you. We'll be in touch about the agreement and next steps."
              : "Thank you for letting us know. If anything changes, reply to our email."}
          </p>
          {response.comment && <p className="whitespace-pre-line text-ink-muted">Your comment: {response.comment}</p>}
          <p className="text-[13px] text-ink-muted">Answered on {formatDay(response.decidedAt)}</p>
        </div>
      </Card>
    );
  }

  return (
    <Card title="Your answer" description="You can add a comment before you confirm. Have a question first? Reply to our email.">
      <div className="flex flex-wrap gap-2">
        <ResponseDialog decision="accepted" token={token} trigger={<Button variant="dark">Accept proposal</Button>} />
        <ResponseDialog decision="declined" token={token} trigger={<Button variant="secondary">Decline</Button>} />
      </div>
    </Card>
  );
}
