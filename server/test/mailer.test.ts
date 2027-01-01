import { expect, it, vi } from "vitest";
import { createEnsendMailer, EmailError } from "../src/config/mailer.js";

const message = {
  senderName: "Sam from Koya",
  to: { name: "Ada", address: "ada@example.com" },
  subject: "Hello",
  html: "<p>Hi</p>",
  idempotencyKey: "key-1",
};
const mailer = (fetch: typeof globalThis.fetch, timeoutMs?: number) =>
  createEnsendMailer({ secret: "secret", senderAddress: "koya@ensend.me", fetch, timeoutMs });

it("sends the documented request and returns Ensend's reference", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async () =>
    Response.json({ message: "ok", statusCode: 200, data: { ref: "abc" } }),
  );
  await expect(mailer(fetch).send(message)).resolves.toEqual({ providerRef: "abc" });
  const [url, init] = fetch.mock.calls[0]!;
  expect(url).toBe("https://api.ensend.co/send/mail");
  expect(init!.headers).toMatchObject({ Authorization: "Bearer secret" });
  expect(JSON.parse(init!.body as string)).toEqual({
    subject: "Hello",
    sender: { name: "Sam from Koya", address: "koya@ensend.me" },
    recipients: [{ name: "Ada", address: "ada@example.com" }],
    message: "<p>Hi</p>",
    options: { idempotencyKey: "key-1" },
  });
});

it("passes on where replies should go", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({}));
  await mailer(fetch).send({ ...message, replyTo: "sam@example.com" });
  expect(JSON.parse(fetch.mock.calls[0]![1]!.body as string)).toMatchObject({ replyAddress: "sam@example.com" });
});

it("reports a refusal, including one that isn't JSON", async () => {
  const refused = mailer(async () => Response.json({ message: "Unknown sender" }, { status: 400 }));
  await expect(refused.send(message)).rejects.toThrow("(400): Unknown sender");
  const html = mailer(async () => new Response("<html>", { status: 502 }));
  await expect(html.send(message)).rejects.toThrow("(502).");
});

it("reports network failures and timeouts", async () => {
  const offline = mailer(async () => {
    throw new TypeError("fetch failed");
  });
  await expect(offline.send(message)).rejects.toThrow(EmailError);
  const slow = mailer(
    (_url, init) =>
      new Promise((_resolve, reject) => {
        init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason));
      }),
    20,
  );
  await expect(slow.send(message)).rejects.toThrow("may still arrive");
});
