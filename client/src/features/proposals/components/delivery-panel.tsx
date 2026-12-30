import { Send } from "lucide-react";
import { Card } from "@/components/common/card";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { formatDay } from "@/lib/format-date";
import { useEndLink, useSendProposal } from "../hooks/use-proposal-mutations";
import type { Delivery, Proposal } from "../types";

const linkText = {
  live: ({ expiresAt }: { expiresAt: string }) => `The client's link works until ${formatDay(expiresAt)}.`,
  expired: ({ expiresAt }: { expiresAt: string }) =>
    `The client's link expired on ${formatDay(expiresAt)}. Send again to give them a new one.`,
  ended: () => "The client's link has been ended. Send again to give them a new one.",
};

function ClientAnswer({ decision, comment, decidedAt }: NonNullable<Delivery["response"]>) {
  return (
    <div className="grid gap-1 wrap-anywhere">
      <p className="font-medium">
        The client {decision} this proposal on {formatDay(decidedAt)}
      </p>
      {comment && <p className="whitespace-pre-line">{comment}</p>}
    </div>
  );
}

/** Sends the approved proposal, and follows its link and the client's answer (FR-17, FR-20 to FR-23). */
export function DeliveryPanel({ proposal, delivery }: { proposal: Proposal; delivery: Delivery }) {
  const send = useSendProposal(proposal.id);
  const endLink = useEndLink(proposal.id);
  const { version, canSend } = proposal;
  const { lastSend, link, response } = delivery;
  const sending = send.isPending || lastSend?.status === "pending";
  const again = version.status === "sent";

  return (
    <Card title="Client">
      {response && <ClientAnswer {...response} />}
      {lastSend?.status === "failed" && !response && (
        <div className="rounded-control border border-danger px-3 py-2 wrap-anywhere text-danger">
          <p className="font-medium">Send failed</p>
          <p>{lastSend.error}</p>
          {lastSend.errorRef && <p className="mt-1 text-xs">Reference: {lastSend.errorRef}</p>}
        </div>
      )}
      {link ? (
        <p className="wrap-anywhere text-ink-muted">
          Sent to {version.clientEmail} on {formatDay(link.sentAt)}. {(again || link.state === "live") && linkText[link.state](link)}
        </p>
      ) : (
        !response && <p className="wrap-anywhere text-ink-muted">Not sent yet. It goes to {version.clientEmail}.</p>
      )}
      {canSend && (
        <div className="flex flex-wrap gap-2">
          <ConfirmDialog
            title={again ? "Send a new link?" : "Send this proposal?"}
            confirmLabel="Send"
            onConfirm={() => send.mutate()}
            trigger={
              <Button variant={again ? "secondary" : "dark"} disabled={sending || endLink.isPending}>
                <Send aria-hidden />
                {sending ? "Sending…" : again ? "Send again" : "Send to client"}
              </Button>
            }
          >
            We&apos;ll email {version.clientName} at {version.clientEmail}. The link works for 7 days.{" "}
            {again && "Their earlier link stops working once the new email is sent. "}
            To change the address, create a new version.
          </ConfirmDialog>
          {again && link?.state === "live" && (
            <ConfirmDialog
              title="End the client's link?"
              confirmLabel="End link"
              danger
              onConfirm={() => endLink.mutate()}
              trigger={
                <Button variant="secondary" disabled={sending || endLink.isPending}>
                  {endLink.isPending ? "Ending…" : "End link"}
                </Button>
              }
            >
              The client can&apos;t open or answer the proposal until you send it again.
            </ConfirmDialog>
          )}
        </div>
      )}
    </Card>
  );
}
