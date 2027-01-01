import { expect, test } from "@playwright/test";
import {
  approve,
  createProposal,
  emailsTo,
  expectNoSidewaysScroll,
  generate,
  openAs,
  send,
  signIn,
  sleepServer,
  submit,
  wakeServer,
} from "./steps.mts";
import { people } from "./settings.mts";

test("a failed draft and a failed email are shown, traceable and can be retried", async ({ page, browser }) => {
  const clientEmail = "client@flaky.example";
  await signIn(page, "tolu");
  const url = await createProposal(page, "Flaky Ltd", clientEmail);

  await page.getByRole("button", { name: "Generate draft" }).click();
  await expect(page.getByText("Claude is temporarily unavailable. Please try again.")).toBeVisible();
  const reference = /[\da-f-]{36}/.exec((await page.getByText(/^Reference:/).textContent()) ?? "")![0];
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("The draft is ready.")).toBeVisible();
  await submit(page);
  const failed = page.getByRole("region", { name: "An email didn't send" });
  await expect(failed.getByText("To Ada Approver")).toBeVisible();
  await page.setViewportSize({ width: 360, height: 740 });
  await expectNoSidewaysScroll(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await failed.getByRole("button", { name: "Resend email" }).click();
  await expect(page.getByText("Email sent.")).toBeVisible();
  await expect(failed).toHaveCount(0);
  await approve(await openAs(browser, "approver"), url);

  await page.reload();
  await send(page);
  await expect(page.getByText("The email service refused the message (400): Mailbox busy")).toBeVisible();
  await expect(page.getByText("Approved", { exact: true }).first()).toBeVisible();
  expect(await emailsTo(clientEmail)).toHaveLength(0);
  await send(page);
  await expect(page.getByText(`Sent to ${clientEmail}`)).toBeVisible();
  expect(await emailsTo(clientEmail)).toHaveLength(1);

  await page.goto("/dashboard/activity?filter=failures");
  const activity = page.getByRole("region", { name: "Activity" });
  await expect(activity.getByText(`Reference: ${reference}`)).toBeVisible();
  await expect(activity.getByText("Emailed the proposal to the client")).toBeVisible();
  await page.setViewportSize({ width: 360, height: 740 });
  await expect(activity.getByText(`Reference: ${reference}`)).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test("a slow email isn't called failed", async ({ page }) => {
  await signIn(page, "tolu");
  await createProposal(page, "Slow Ltd", "client@slow.example");
  await generate(page);
  await submit(page);
  await expect(page.getByText("Submitted for approval. The email is still on its way.")).toBeVisible();
  await expect.poll(async () => (await emailsTo(people.approver.email)).some(({ subject }) => /Slow Ltd/.test(subject))).toBe(true);
  await page.reload();
  await expect(page.getByText(/^Waiting for Ada Approver/)).toBeVisible();
  await expect(page.getByRole("region", { name: "An email didn't send" })).toHaveCount(0);
});

test("a sleeping server is explained, and the page then loads by itself", async ({ page }) => {
  await signIn(page, "uche");
  await createProposal(page, "Sleepy Ltd", "client@sleepy.example");
  const notice = page.getByText("You don't need to refresh.");
  try {
    await sleepServer();
    // The dashboard waits on the server, the client's page in the browser.
    await page.goto("/dashboard/proposals", { waitUntil: "commit" });
    await expect(notice).toBeVisible();
    await wakeServer();
    await expect(page.getByRole("link", { name: "Sleepy Ltd" })).toBeVisible();
    await expect(notice).toHaveCount(0);

    await sleepServer();
    await page.goto(`/p#${"x".repeat(43)}`);
    await expect(notice).toBeVisible();
    await wakeServer();
    await expect(page.getByText("We can't open this proposal")).toBeVisible();
  } finally {
    await wakeServer();
  }
});

test("a browser error is reported without the client's token", async ({ page }) => {
  const token = "Zk3v-9_aQ".repeat(5).slice(0, 43);
  const reports: string[] = [];
  await page.route("https://sentry.invalid/**", async (route) => {
    reports.push(route.request().postData() ?? "");
    await route.fulfill({ json: {} });
  });
  await page.goto(`/p#${token}`);
  await expect(page.getByText("We can't open this proposal")).toBeVisible();
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error(`Broken for ngozi@acme.example at ${location.href}`);
    });
  });
  await expect.poll(() => reports.join("")).toContain("Broken for");
  for (const secret of [token, "ngozi@acme.example"]) expect(reports.join("")).not.toContain(secret);
});
