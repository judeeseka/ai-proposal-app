import { expect, test } from "@playwright/test";
import { clientLink, createProposal, expireLinks, openAs, send, sendNewProposal, signIn, signInHere } from "./steps.mts";

test("signing in returns to the page that was asked for", async ({ page }) => {
  await page.goto("/dashboard/activity?filter=failures");
  await expect(page).toHaveURL(/\/login\?next=/);
  await signInHere(page, "sam");
  await expect(page).toHaveURL(/\/dashboard\/activity\?filter=failures$/);
});

test("a colleague's proposal and activity stay hidden", async ({ page, browser }) => {
  await signIn(page, "tolu");
  const url = await createProposal(page, "Private Ltd", "client@private.example");

  const colleague = await openAs(browser, "uche");
  await colleague.goto(url);
  await expect(colleague.getByText("We couldn't find that.")).toBeVisible();
  await colleague.goto("/dashboard/activity");
  await expect(colleague.getByRole("heading", { name: "Activity", level: 1 })).toBeVisible();
  await expect(colleague.getByText("Loading activity…")).toHaveCount(0);
  await expect(colleague.getByText("Private Ltd")).toHaveCount(0);
  await expect(colleague.getByRole("link", { name: "Accounts" })).toHaveCount(0);

  const approver = await openAs(browser, "approver");
  await approver.goto("/dashboard/activity");
  await expect(approver.getByText("Private Ltd").first()).toBeVisible();
  await approver.getByRole("link", { name: "Accounts" }).click();
  await expect(approver.getByText("Signed in").first()).toBeVisible();
});

test("ended and expired links are refused, and a new one works", async ({ page, browser }) => {
  const clientEmail = "client@links.example";
  await signIn(page, "uche");
  const { link: first } = await sendNewProposal(browser, page, "Links Ltd", clientEmail);
  const client = await (await browser.newContext()).newPage();
  const open = async (link: string) => {
    // Only the part after # differs, so leave the page first.
    await client.goto("about:blank");
    await client.goto(link);
  };
  const refused = client.getByText("We can't open this proposal");
  await open(first);
  await expect(client.getByRole("button", { name: "Accept proposal" })).toBeVisible();

  await page.getByRole("button", { name: "End link" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "End link" }).click();
  await expect(page.getByText("The client's link has been ended.")).toBeVisible();
  await open(first);
  await expect(refused).toBeVisible();

  await send(page, "Send again");
  await expect(page.getByText(/^Sent to .* works until/)).toBeVisible();
  const second = await clientLink(clientEmail);
  expect(second).not.toBe(first);
  await open(second);
  await expect(client.getByRole("button", { name: "Accept proposal" })).toBeVisible();

  await expireLinks(clientEmail);
  await open(second);
  await expect(refused).toBeVisible();
  await page.reload();
  await expect(page.getByText(/link expired on/)).toBeVisible();
});
