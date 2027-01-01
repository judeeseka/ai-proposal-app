import { expect, test } from "@playwright/test";
import { createProposal, expectNoSidewaysScroll, generate, openAs, signIn, submit } from "./steps.mts";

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

test("the salesperson settles each warning, and the approver gets the background instead", async ({ page, browser }) => {
  await signIn(page, "tolu");
  const url = await createProposal(page, "Asking Ltd", "client@asking.example");
  const ending = "The last line of the brief.";
  await page.getByLabel("Paste text").fill(`The brief starts here. ${"They pay late. ".repeat(40)}${ending}`);
  await page.getByRole("button", { name: "Add text" }).click();
  await expect(page.getByText("Text added.")).toBeVisible();
  await generate(page);

  const question = "Worth clarifying: Is payroll out of scope?";
  const submitButton = page.getByRole("button", { name: "Submit for approval" });
  await expect(page.getByText("Project scope has 1 warning to settle.")).toBeVisible();
  await expect(submitButton).toBeDisabled();
  await page.setViewportSize({ width: 360, height: 740 });
  await expectNoSidewaysScroll(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole("button", { name: `Mark as checked: ${question}` }).click();
  await expect(page.getByText(question)).toHaveCount(0);

  await page.getByRole("textbox", { name: "Goals and objectives" }).fill("Faster payment and fewer calls.");
  await page.getByRole("button", { name: "Save intake" }).click();
  for (const section of ["Introduction", "Project scope", "Recommended approach", "Deliverables"]) {
    await expect(submitButton).toBeDisabled();
    const confirm = page.getByRole("button", { name: `Mark as checked: ${section} is still right` });
    await confirm.click();
    await expect(confirm).toHaveCount(0);
  }
  await submit(page);

  const approver = await openAs(browser, "approver", { viewport: { width: 360, height: 740 } });
  await approver.goto(url);
  await expect(approver.getByText("The project covers invoicing.")).toBeVisible();
  await expect(approver.getByText(/Worth clarifying|Mark as checked|changed after this was written/)).toHaveCount(0);
  const toggle = approver.getByRole("button", { name: "Full text of Pasted text" });
  await expect(approver.getByText(ending)).toHaveCount(0);
  await toggle.click();
  await expect(approver.getByText(ending)).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expectNoSidewaysScroll(approver);
  await toggle.click();
  await expect(approver.getByText(ending)).toHaveCount(0);
});

test("pricing edited in the draft is the same value as in the intake", async ({ page }) => {
  await signIn(page, "tolu");
  await createProposal(page, "Terms Ltd", "client@terms.example");
  await generate(page);
  const intake = page.getByLabel("Pricing", { exact: true });
  const edit = page.getByRole("button", { name: "Edit Pricing" });
  await expect(page.getByRole("button", { name: "Edit Timeline" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Regenerate (Pricing|Timeline)/ })).toHaveCount(0);

  await edit.click();
  await page.getByRole("textbox", { name: "Edit pricing" }).fill("$7,500, in two parts");
  await expect(page.getByRole("button", { name: "Submit for approval" })).toBeDisabled();
  await page.getByRole("button", { name: "Save section" }).click();
  await expect(page.getByRole("textbox", { name: "Edit pricing" })).toHaveCount(0);
  await expect(intake).toHaveValue("$7,500, in two parts");

  // Saving something else on the form must not bring the old price back.
  await page.getByLabel("Client name").fill("Ngozi Bello");
  await page.getByRole("button", { name: "Save intake" }).click();
  await expect(page.getByText("Intake saved.")).toBeVisible();
  await page.reload();
  await expect(intake).toHaveValue("$7,500, in two parts");
  await expect(page.getByRole("article").getByText("$7,500, in two parts")).toBeVisible();

  await intake.fill("$8,000");
  await expect(edit).toBeDisabled();
  await page.getByRole("button", { name: "Save intake" }).click();
  await expect(page.getByRole("article").getByText("$8,000")).toBeVisible();
  await expect(edit).toBeEnabled();
});

test("Claude isn't asked until every intake field is filled in", async ({ page }) => {
  await signIn(page, "tolu");
  await createProposal(page, "Gaps Ltd", "client@gaps.example");
  await expect(page.getByLabel("Salesperson name")).toHaveValue("Tolu Seller");
  await expect(page.getByLabel("Salesperson name")).not.toBeEditable();

  const scope = page.getByRole("textbox", { name: "Project scope" });
  await scope.fill("");
  await page.getByLabel("Pricing", { exact: true }).fill("");
  await page.getByRole("button", { name: "Generate draft" }).click();
  await expect(page.getByText("NEEDS INPUT: add the project scope.")).toBeVisible();
  await expect(page.getByText("NEEDS INPUT: add the pricing.")).toBeVisible();
  await expect(scope).toBeFocused();
  await expect(page.getByText("Nothing has been generated yet.")).toBeVisible();

  await scope.fill("Stock control for one shop.");
  await expect(page.getByText("NEEDS INPUT: add the project scope.")).toHaveCount(0);
  await page.getByLabel("Pricing", { exact: true }).fill("$5,000");
  await generate(page);

  // Cleared after the draft was written, so regenerating stops too.
  await scope.fill("");
  await page.getByRole("button", { name: "Regenerate Introduction" }).click();
  await page.getByRole("button", { name: "Regenerate section" }).click();
  await expect(page.getByText("NEEDS INPUT: add the project scope.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Use new text for Introduction" })).toHaveCount(0);

  await page.getByRole("button", { name: "Save intake" }).click();
  await expect(page.getByText("Project scope is empty in the intake.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Submit for approval" })).toBeDisabled();
});

test("the date of call can be today but not later", async ({ page }) => {
  await signIn(page, "tolu");
  await page.goto("/dashboard/proposals/new");
  const date = page.getByLabel("Date of call");
  await expect(date).toHaveAttribute("max", /^\d{4}-\d{2}-\d{2}$/);
  const today = (await date.getAttribute("max"))!;
  const tomorrow = new Date(Date.parse(today) + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  await page.getByLabel("Company name").fill("Dates Ltd");
  await date.fill(tomorrow);
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByText("Date of call can't be in the future.")).toBeVisible();

  await date.fill(today);
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("heading", { name: "Dates Ltd", level: 1 })).toBeVisible();
});
