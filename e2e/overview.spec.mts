import { expect, type Page, test } from "@playwright/test";
import { createProposal, expectNoSidewaysScroll, generate, openAs, signIn, submit } from "./steps.mts";

const card = (page: Page, name: string) => page.getByRole("region", { name });

test("a returned proposal is listed until it is submitted again", async ({ page, browser }) => {
  const company = "Overview Ltd";
  await signIn(page, "uche");
  await expect(page.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
  await expect(card(page, "Needs your action")).toBeVisible();
  await expect(card(page, "Waiting for your decision")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Review approvals" })).toHaveCount(0);

  const url = await createProposal(page, company, "client@overview.example");
  await expect(page.getByRole("link", { name: "Overview" })).not.toHaveAttribute("aria-current", "page");
  await generate(page);
  await submit(page);

  const approver = await openAs(browser, "approver");
  await card(approver, "Waiting for your decision").getByRole("link", { name: `Review: ${company}` }).click();
  await expect(approver).toHaveURL(url);
  await approver.getByLabel("Comment").fill("Add a start date.");
  await approver.getByRole("button", { name: "Request changes" }).click();
  await expect(approver.getByText("Changes requested").first()).toBeVisible();

  await page.goto("/dashboard");
  await page.setViewportSize({ width: 360, height: 740 });
  const revise = card(page, "Needs your action").getByRole("link", { name: `Revise: ${company}` });
  await expect(revise).toBeVisible();
  await expect(card(page, "Performance")).toBeVisible();
  await expectNoSidewaysScroll(page);
  await revise.click();
  await expect(page).toHaveURL(url);
  await submit(page);

  await page.goto("/dashboard");
  await expect(card(page, "Needs your action")).toBeVisible();
  await expect(revise).toHaveCount(0);
});

test("a count opens the list it counts", async ({ page }) => {
  await signIn(page, "approver");
  await page.getByRole("list", { name: "Proposal counts" }).getByRole("link", { name: /^Pending approval/ }).click();
  await expect(page).toHaveURL(/\/dashboard\/proposals\?status=pending_approval$/);
});

test("performance follows the chosen period, and the keyboard reaches each bar", async ({ page }) => {
  await signIn(page, "approver");
  const performance = card(page, "Performance");
  const bars = performance.getByRole("group", { name: /^Proposals created and accepted/ }).getByRole("img");
  await expect(bars).toHaveCount(30);
  await performance.getByRole("link", { name: "Year" }).click();
  await expect(page).toHaveURL(/\/dashboard\?period=year$/);
  await expect(bars).toHaveCount(12);

  await bars.last().focus();
  await expect(bars.last().getByText("Created")).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(bars.nth(10)).toBeFocused();
  await expect(bars.last().getByText("Created")).toBeHidden();

  await page.reload();
  await expect(bars).toHaveCount(12);
  await performance.getByRole("link", { name: "Week" }).click();
  await expect(bars).toHaveCount(7);
});
