import { expect, test } from "@playwright/test";
import { createProposal, generate, openAs, signIn, submit } from "./steps.mts";

test("a returned proposal is revised and submitted again", async ({ page, browser }) => {
  await signIn(page, "tolu");
  const url = await createProposal(page, "Returned Ltd", "client@returned.example");
  await generate(page);
  await submit(page);

  const approver = await openAs(browser, "approver");
  await approver.goto(url);
  await approver.getByRole("button", { name: "Request changes" }).click();
  await expect(approver.getByText("Say what needs to change.")).toBeVisible();
  await approver.getByLabel("Comment").fill("Name the deliverables.");
  await approver.getByRole("button", { name: "Request changes" }).click();
  await expect(approver.getByText(/^Changes requested by/)).toBeVisible();

  await page.reload();
  await expect(page.getByText("Ada Approver asked for changes")).toBeVisible();
  await page.getByRole("button", { name: "Edit Deliverables" }).click();
  await page.getByLabel("Edit deliverables").fill("- A documented process");
  await page.getByRole("button", { name: "Save section" }).click();
  await expect(page.getByText("A documented process")).toBeVisible();
  await submit(page);
});

test("regenerating changes one section, and only when the new text is chosen", async ({ page }) => {
  await signIn(page, "tolu");
  await createProposal(page, "Rewrite Ltd", "client@rewrite.example");
  await generate(page);
  const rewrite = async (instruction: string) => {
    await page.getByRole("button", { name: "Regenerate Project scope" }).click();
    await page.getByLabel("What should change in project scope?").fill(instruction);
    await page.getByRole("button", { name: "Regenerate section" }).click();
    await expect(page.getByText(instruction)).toBeVisible();
  };

  await rewrite("Mention the Lagos office.");
  await page.getByRole("button", { name: "Keep current text for Project scope" }).click();
  await expect(page.getByText("Mention the Lagos office.")).toHaveCount(0);
  await expect(page.getByText("The project covers invoicing.")).toBeVisible();

  await rewrite("Mention the Abuja office.");
  await page.getByRole("button", { name: "Use new text for Project scope" }).click();
  await expect(page.getByText("The project covers invoicing.")).toHaveCount(0);
  await expect(page.getByText("Mention the Abuja office.")).toBeVisible();
  for (const unchanged of ["Rewrite Ltd needs faster invoicing.", "We would start with a review.", "A new invoicing process"]) {
    await expect(page.getByText(unchanged)).toBeVisible();
  }
});
