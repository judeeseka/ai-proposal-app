import { z } from "zod";
import { env } from "./env.js";

export type Message = {
  /** Shown as the sender. The address is always the verified one. */
  senderName: string;
  to: { name: string; address: string };
  /** Where replies go, when that isn't the sender. */
  replyTo?: string;
  subject: string;
  html: string;
  /** Ensend drops a second send that uses the same key. */
  idempotencyKey: string;
};

/** Resolves once the provider accepts the message, which doesn't prove it was delivered. */
export type Mailer = { send(message: Message): Promise<{ providerRef: string | null }> };

/** The message is safe to show an approver. */
export class EmailError extends Error {}

type Options = {
  secret: string;
  senderAddress: string;
  /** Keep this below SEND_MS in send-queries.ts, after which a send counts as interrupted. */
  timeoutMs?: number;
  fetch?: typeof fetch;
};

// Ensend's docs don't describe responses. These shapes come from its SDK, ensend@0.0.11.
const successBody = z.object({ data: z.object({ ref: z.string() }) });
const errorBody = z.object({ message: z.string() });

export function createEnsendMailer({ secret, senderAddress, timeoutMs = 45_000, fetch: send = fetch }: Options): Mailer {
  return {
    async send({ senderName, to, replyTo, subject, html, idempotencyKey }) {
      let response: Response;
      let body: unknown;
      try {
        response = await send("https://api.ensend.co/send/mail", {
          method: "POST",
          headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            subject,
            sender: { name: senderName, address: senderAddress },
            recipients: [to],
            replyAddress: replyTo,
            message: html,
            options: { idempotencyKey },
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        body = await response.json().catch((error: unknown) => {
          if (error instanceof SyntaxError) return null;
          throw error;
        });
      } catch (error) {
        const timedOut = error instanceof Error && error.name === "TimeoutError";
        throw new EmailError(
          timedOut
            ? "The email service didn't confirm this message. It may still arrive, so check before sending it again."
            : "The email service could not be reached.",
          { cause: error },
        );
      }
      if (response.status !== 200) {
        const reason = errorBody.safeParse(body);
        throw new EmailError(
          `The email service refused the message (${response.status})${reason.success ? `: ${reason.data.message.slice(0, 300)}` : "."}`,
        );
      }
      const accepted = successBody.safeParse(body);
      return { providerRef: accepted.success ? accepted.data.data.ref : null };
    },
  };
}

export const mailer = createEnsendMailer({
  secret: env.ENSEND_SECRET,
  senderAddress: env.ENSEND_SENDER_ADDRESS,
});
