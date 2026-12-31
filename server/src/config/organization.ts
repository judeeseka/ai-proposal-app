/** The one place the server gets the company's name from. The client app has its own copy in lib/organization.ts. */
export const ORGANIZATION_NAME = "Koya Talent";

const tidy = (name: string | null) => (name ?? "").replace(/\s+/g, " ").trim();

/** How a colleague is introduced, in the "From" name and in the text: "Sam Seller from Koya Talent". */
export const fromOrganization = (name: string | null) =>
  tidy(name) ? `${tidy(name)} from ${ORGANIZATION_NAME}` : ORGANIZATION_NAME;

/** The "From" name when someone outside the company caused the email, so it doesn't look like they work here. */
export const viaOrganization = (name: string | null) =>
  tidy(name) ? `${tidy(name)} via ${ORGANIZATION_NAME}` : ORGANIZATION_NAME;
