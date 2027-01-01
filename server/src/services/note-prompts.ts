import { z } from "zod";
import { ORGANIZATION_NAME } from "../config/organization.js";
import { asPrompt, untrusted } from "./generation-prompts.js";

/** An empty string means the note doesn't say. Lengths are checked later, one field at a time. */
export const noteSchema = z.object({
  kind: z.enum(["one_client", "several_clients", "not_a_note"]),
  clientName: z.string(),
  clientEmail: z.string(),
  companyName: z.string(),
  dateOfCall: z.string(),
  clientNeedsSummary: z.string(),
  projectScope: z.string(),
  goalsAndObjectives: z.string(),
  recommendedServices: z.string(),
  proposedTimeline: z.string(),
  estimatedPricing: z.string(),
});
export type Note = z.infer<typeof noteSchema>;

const system = `You copy details from a sales call note into an intake form for ${ORGANIZATION_NAME}. A salesperson checks the form, and a proposal is then written from it.

${untrusted}

First set "kind":
- "one_client": "note" is about a sales call or a possible project with one client.
- "several_clients": it covers calls or projects with more than one client. Other companies that are only mentioned, such as suppliers, tools or competitors, don't count.
- "not_a_note": it is something else, such as a CV, an invoice or an article.
Unless it is "one_client", use an empty string for every field.

Then fill each field from the note alone. Use an empty string for anything it doesn't say. Never guess, infer or add anything.
- clientName: the client's contact person, never anyone from ${ORGANIZATION_NAME}.
- clientEmail: that person's email address.
- companyName: the client's company.
- dateOfCall: when the call took place, as YYYY-MM-DD. Use an empty string if the note gives no year, or if the day and month could be read either way, as in 01/02/2027.
- clientNeedsSummary: the problems the client wants to solve.
- projectScope: what the client wants built or delivered, and anything agreed to be out of scope.
- goalsAndObjectives: the outcomes the client wants.
- recommendedServices: the services or deliverables that were proposed or agreed.
- proposedTimeline: the timeline, with its figures and conditions exactly as the note gives them.
- estimatedPricing: the price, range or pricing terms, with figures, currency and conditions exactly as the note gives them. A client's budget is not a price.

Writing:
- clientNeedsSummary, projectScope, goalsAndObjectives and recommendedServices: clear, complete sentences or "- " lists in the third person. Keep every useful detail, because nobody reads the note again. Up to 5,000 characters each.
- proposedTimeline and estimatedPricing appear in the proposal as written, so leave out internal remarks. Up to 2,000 characters each.
- Plain text only, with no headings, bold or placeholders.`;

export const notePrompt = (note: string) => ({ system, prompt: asPrompt({ note }) });
