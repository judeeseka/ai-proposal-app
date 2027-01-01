import { type Browser, type BrowserContextOptions, expect, type Page } from "@playwright/test";
import { CONTROL_PORT, PASSWORD, people } from "./settings.mts";

type Person = keyof typeof people;

const control = async (path: string) => {
  const response = await fetch(`http://localhost:${CONTROL_PORT}${path}`);
  if (!response.ok) throw new Error(`The test server answered ${response.status} for ${path}`);
  return response;
};
export const sleepServer = () => control("/sleep");
export const wakeServer = () => control("/wake");
export const expireLinks = (to: string) => control(`/expire-links?to=${encodeURIComponent(to)}`);
export const emailsTo = async (to: string) =>
  (await (await control(`/emails?to=${encodeURIComponent(to)}`)).json()) as { subject: string; message: string }[];

/** The link in the newest email to this client. */
export async function clientLink(to: string) {
  const link = /href="([^"]*\/p#[\w-]+)"/.exec((await emailsTo(to)).at(-1)?.message ?? "")?.[1];
  if (!link) throw new Error(`No link was emailed to ${to}`);
  return link;
}

/** Fills in the sign-in page that is already open. */
export async function signInHere(page: Page, person: Person) {
  await page.getByLabel("Email").fill(people[person].email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function signIn(page: Page, person: Person) {
  await page.goto("/login");
  await signInHere(page, person);
  await expect(page.getByRole("heading", { name: "Proposals", level: 1 })).toBeVisible();
}

/** A separate browser session, as another person would have. */
export async function openAs(browser: Browser, person: Person, options?: BrowserContextOptions) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await signIn(page, person);
  return page;
}

export async function createProposal(page: Page, company: string, clientEmail: string) {
  await page.goto("/dashboard/proposals/new");
  const fields = {
    "Client name": "Ngozi Obi",
    "Client email": clientEmail,
    "Company name": company,
    "Date of call": "2026-12-01",
    "Client needs": "Invoicing is slow.",
    "Project scope": "Invoicing for one office.",
    "Goals and objectives": "Faster payment.",
    "Services or deliverables": "Process design.",
    Timeline: "6 weeks",
    Pricing: "$5,000",
  };
  for (const [label, value] of Object.entries(fields)) await page.getByLabel(label).fill(value);
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("heading", { name: company, level: 1 })).toBeVisible();
  await page.waitForURL(/\/dashboard\/proposals\/[\da-f-]{36}$/);
  return page.url();
}

export async function generate(page: Page) {
  await page.getByRole("button", { name: "Generate draft" }).click();
  await expect(page.getByText("The draft is ready.")).toBeVisible();
}

async function choose(page: Page, approver: string) {
  await page.getByRole("dialog").getByLabel("Approver").click();
  await page.getByRole("option", { name: approver }).click();
}

export async function submit(page: Page, approver = "Ada Approver") {
  await page.getByRole("button", { name: "Submit for approval" }).click();
  await choose(page, approver);
  await page.getByRole("dialog").getByRole("button", { name: "Submit" }).click();
  await expect(page.getByText("Pending approval").first()).toBeVisible();
}

export async function askAnother(page: Page, approver: string) {
  await page.getByRole("button", { name: "Ask another approver" }).click();
  // Chosen already when there is only one other.
  await expect(page.getByRole("dialog").getByLabel("Approver")).toHaveText(approver);
  await page.getByRole("dialog").getByRole("button", { name: "Ask", exact: true }).click();
}

export async function approve(page: Page, url: string) {
  await page.goto(url);
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText(/^Approved by/)).toBeVisible();
}

export async function send(page: Page, button = "Send to client") {
  await page.getByRole("button", { name: button }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Send" }).click();
}

/** Takes a new proposal all the way to the client. */
export async function sendNewProposal(browser: Browser, owner: Page, company: string, clientEmail: string) {
  const url = await createProposal(owner, company, clientEmail);
  await generate(owner);
  await submit(owner);
  const approver = await openAs(browser, "approver");
  await approve(approver, url);
  await approver.context().close();
  await owner.reload();
  await send(owner);
  await expect(owner.getByText(/^Sent to/)).toBeVisible();
  return { url, link: await clientLink(clientEmail) };
}

/** Nothing should make the page scroll sideways. */
export async function expectNoSidewaysScroll(page: Page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra).toBeLessThanOrEqual(0);
}
