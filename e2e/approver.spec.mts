import { expect, test } from "@playwright/test";
import { approve, askAnother, createProposal, emailsTo, expectNoSidewaysScroll, generate, openAs, signIn, submit } from "./steps.mts";
import { people } from "./settings.mts";

test("only the chosen approver is emailed, and another can be asked", async ({ page, browser }) => {
  const company = "Chosen Ltd";
  const requests = async (to: string) => (await emailsTo(to)).filter(({ subject }) => subject.endsWith(company)).length;
  await signIn(page, "sam");
  const url = await createProposal(page, company, "client@chosen.example");
  await generate(page);

  await page.getByRole("button", { name: "Submit for approval" }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Submit" })).toBeDisabled();
  await page.getByRole("button", { name: "Cancel" }).click();
  await submit(page, "Ada Approver");
  await expect(page.getByText(/^Waiting for Ada Approver, asked on/)).toBeVisible();
  await expect.poll(() => requests(people.approver.email)).toBe(1);
  expect(await requests(people.bola.email)).toBe(0);

  await askAnother(page, "Bola Approver");
  await expect(page.getByText(/^Waiting for Bola Approver, asked on/)).toBeVisible();
  await expect.poll(() => requests(people.bola.email)).toBe(1);
  await page.setViewportSize({ width: 360, height: 740 });
  await expectNoSidewaysScroll(page);

  const ada = await openAs(browser, "approver");
  await ada.goto("/dashboard/approvals");
  await expect(ada.getByRole("row", { name: new RegExp(company) }).getByText("Bola Approver")).toBeVisible();

  const bola = await openAs(browser, "bola");
  await bola.goto("/dashboard/approvals");
  await expect(bola.getByRole("row", { name: new RegExp(company) }).getByText("You", { exact: true })).toBeVisible();
  await bola.setViewportSize({ width: 360, height: 740 });
  await expect(bola.getByText("Asked: You")).toBeVisible();
  await expectNoSidewaysScroll(bola);
  await approve(bola, url);
});
