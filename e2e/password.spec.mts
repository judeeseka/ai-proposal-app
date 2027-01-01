import { expect, test } from "@playwright/test";
import { emailsTo, openAs } from "./steps.mts";

test("an invited person sets a password they can see, and the used link is then refused", async ({ page, browser }) => {
  const email = "new@koya.example";
  const password = "8 chars!";
  const approver = await openAs(browser, "approver");
  await approver.goto("/dashboard/users");
  await approver.getByRole("button", { name: "Invite user" }).click();
  await approver.getByLabel("Name").fill("New Seller");
  await approver.getByLabel("Email").fill(email);
  await approver.getByRole("button", { name: "Send invite" }).click();
  await expect.poll(async () => (await emailsTo(email)).length).toBe(1);
  const link = /href="([^"]*\/accept-invite#[\w-]+)"/.exec((await emailsTo(email))[0]!.message)![1]!;

  await page.goto(link);
  const field = page.getByLabel("New password", { exact: true });
  await field.fill("7 chars");
  await page.getByRole("button", { name: "Set password" }).click();
  await expect(page.getByText("Use at least 8 characters.")).toBeVisible();

  await field.fill(password);
  await expect(field).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show password" }).first().click();
  await expect(field).toHaveAttribute("type", "text");
  await expect(field).toHaveValue(password);
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(field).toHaveAttribute("type", "password");
  await page.getByLabel("Repeat new password").fill(password);
  await page.getByRole("button", { name: "Set password" }).click();
  await expect(page.getByText("Your password is set.")).toBeVisible();

  await page.goto("/login");
  await page.goto(link);
  await expect(page.getByText("This link has expired or was already used.")).toBeVisible();
  await expect(page.getByText("Reference:")).toHaveCount(0);
});
