import { expect, type Page, test } from "@playwright/test";
import { expectNoSidewaysScroll, generate, signIn } from "./steps.mts";

const note = (company: string) => `Client: Ngozi Obi
Email: ngozi@acme.example
Company: ${company}
Date: 2026-12-01
Needs: Invoicing is slow.
Scope: Invoicing for one office.
Goals: Faster payment.
Services: Process design.
Timeline: 6 weeks`;

/** Goes through the button, as a person does. The hidden input exists before the page can react to it. */
async function uploadNote(page: Page, text: string) {
  await expect(async () => {
    const chooser = page.waitForEvent("filechooser", { timeout: 1000 });
    await page.getByRole("button", { name: "Choose file" }).click();
    await (await chooser).setFiles({ name: "call.txt", mimeType: "text/plain", buffer: Buffer.from(text) });
  }).toPass();
}

test("a call note fills the intake, and the proposal carries on as usual @mobile", async ({ page }, { project }) => {
  const company = `Noted ${project.name}`;
  await signIn(page, "uche");
  await page.goto("/dashboard/proposals/new");
  await uploadNote(page, note(company));
  await expect(page.getByLabel("Company name")).toHaveValue(company);
  await expect(page.getByLabel("Date of call")).toHaveValue("2026-12-01");
  await expect(page.getByLabel("Timeline")).toHaveValue("6 weeks");
  await expect(page.getByText("Still to fill in: pricing.")).toBeVisible();
  await expectNoSidewaysScroll(page);

  await page.getByLabel("Pricing").fill("$5,000");
  await expect(page.getByText(/^Still to fill in/)).toHaveCount(0);
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("heading", { name: company, level: 1 })).toBeVisible();
  await generate(page);
  await page.goto("/dashboard/activity");
  await expect(page.getByText("Read a call note").first()).toBeVisible();
});

test("text that is already typed stays until the salesperson chooses", async ({ page }) => {
  await signIn(page, "uche");
  await page.goto("/dashboard/proposals/new");
  const needs = page.getByLabel("Client needs", { exact: true });
  const scope = page.getByLabel("Project scope", { exact: true });
  await needs.fill("My own needs.");
  await scope.fill("My own scope.");
  await page.getByLabel("Paste text").fill(note("Choosy Ltd"));
  await page.getByRole("button", { name: "Fill in from text" }).click();
  await expect(page.getByLabel("Company name")).toHaveValue("Choosy Ltd");
  await expect(page.getByLabel("Paste text")).toHaveValue("");
  await expect(page.getByText("2 fields already had different text.")).toBeVisible();
  await expect(needs).toHaveValue("My own needs.");

  await page.getByRole("button", { name: "Use note's text for Client needs" }).click();
  await expect(needs).toHaveValue("Invoicing is slow.");
  await expect(needs).toBeFocused();
  await needs.fill("Invoicing is slow and costly.");
  await page.getByRole("button", { name: "Keep current text for Project scope" }).click();
  await expect(scope).toHaveValue("My own scope.");
  await expect(page.getByText("From the note")).toHaveCount(0);
  await expect(needs).toHaveValue("Invoicing is slow and costly.");
});

test("a note that can't be read leaves the form and the pasted text alone", async ({ page }) => {
  await signIn(page, "uche");
  await page.goto("/dashboard/proposals/new");
  await page.getByLabel("Client name").fill("Typed name");
  await page.getByLabel("Paste text").fill(note("Flaky Notes Ltd"));
  await page.getByRole("button", { name: "Fill in from text" }).click();
  await expect(page.getByText("Claude is temporarily unavailable. Please try again.")).toBeVisible();
  await expect(page.getByText(/^Reference:/)).toBeVisible();
  await expect(page.getByLabel("Client name")).toHaveValue("Typed name");
  await expect(page.getByLabel("Company name")).toHaveValue("");
  await page.getByRole("button", { name: "Fill in from text" }).click();
  await expect(page.getByLabel("Company name")).toHaveValue("Flaky Notes Ltd");
});
