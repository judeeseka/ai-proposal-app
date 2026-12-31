import { expect, test } from "@playwright/test";
import { approve, clientLink, createProposal, emailsTo, expectNoSidewaysScroll, generate, openAs, send, signIn, submit } from "./steps.mts";

test("a proposal goes from intake to acceptance @mobile", async ({ page, browser }, { project }) => {
  const company = `Acme ${project.name}`;
  const clientEmail = `ngozi-${project.name}@acme.example`;
  const use = { viewport: project.use.viewport };

  await signIn(page, "sam");
  const url = await createProposal(page, company, clientEmail);
  await generate(page);
  await page.getByRole("button", { name: "Edit Deliverables" }).click();
  await page.getByLabel("Edit deliverables").fill("- A new invoicing process\n- Staff training");
  await page.getByRole("button", { name: "Save section" }).click();
  await expect(page.getByText("Staff training")).toBeVisible();
  await expectNoSidewaysScroll(page);
  await submit(page);
  await expect(page.getByRole("button", { name: "Send to client" })).toHaveCount(0);

  const approver = await openAs(browser, "approver", use);
  await approver.goto("/dashboard/approvals");
  await expect(approver.getByRole("link", { name: company })).toBeVisible();
  await approve(approver, url);
  await expectNoSidewaysScroll(approver);

  await page.reload();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  await send(page);
  await expect(page.getByText(`Sent to ${clientEmail}`)).toBeVisible();
  expect((await emailsTo(clientEmail)).map(({ subject }) => subject)).toEqual([`Proposal for ${company}`]);

  // A new browser session, because the client has no account.
  const client = await (await browser.newContext(use)).newPage();
  await client.goto(await clientLink(clientEmail));
  await expect(client.getByText("Staff training")).toBeVisible();
  await expect(client.getByText("$5,000")).toBeVisible();
  await expectNoSidewaysScroll(client);
  await client.getByRole("button", { name: "Accept proposal" }).click();
  await client.getByLabel("Comment (optional)").fill("Looking forward to it.");
  await client.getByRole("dialog").getByRole("button", { name: "Accept" }).click();
  await expect(client.getByText("You accepted this proposal")).toBeVisible();

  await page.reload();
  await expect(page.getByText("The client accepted this proposal")).toBeVisible();
  await expect(page.getByText("Looking forward to it.")).toBeVisible();

  await page.goto("/dashboard/activity");
  const activity = page.getByRole("region", { name: "Activity" });
  await expect(activity.getByText("Accepted the proposal").first()).toBeVisible();
  await expect(activity.getByText("Emailed the proposal to the client").first()).toBeVisible();
  await expectNoSidewaysScroll(page);
  await activity.getByRole("link", { name: company }).first().click();
  await expect(page.getByRole("heading", { name: company, level: 1 })).toBeVisible();
});
