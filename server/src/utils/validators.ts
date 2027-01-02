import { z } from "zod";
import { approvalDecision, clientDecision, proposalStatus, sectionKind } from "../db/schema.js";

const empty = z.object({}).strict();

/** Every request is checked in full. Schemas extend this with the parts they accept. */
export const noInputSchema = z.object({ body: empty.optional(), params: empty, query: empty });

const emailField = z
  .string({ error: "Enter an email address." })
  .trim()
  .toLowerCase()
  .max(254, "That email address is too long.")
  .pipe(z.email("Enter a valid email address."));

const token = z.string({ error: "This link is incomplete." }).min(1, "This link is incomplete.").max(200);

export const loginSchema = noInputSchema.extend({
  body: z
    .object({
      email: emailField,
      password: z.string({ error: "Enter your password." }).min(1, "Enter your password.").max(200),
    })
    .strict(),
});

export const checkLinkSchema = noInputSchema.extend({ body: z.object({ token }).strict() });

export const setPasswordSchema = noInputSchema.extend({
  body: z
    .object({
      token,
      password: z
        .string({ error: "Enter a password." })
        .min(8, "Use at least 8 characters.")
        .max(200, "Use at most 200 characters."),
    })
    .strict(),
});

/** Required on every request that sends an email. */
const idempotencyKey = z.uuid("This request needs a valid Idempotency-Key header.");

export const idSchema = noInputSchema.extend({
  params: z.object({ id: z.uuid("That address isn't valid.") }).strict(),
});

export const resendInviteSchema = idSchema.extend({ idempotencyKey });
export const sendProposalSchema = idSchema.extend({ idempotencyKey });

export const inviteUserSchema = noInputSchema.extend({
  idempotencyKey,
  body: z
    .object({
      name: z
        .string({ error: "Enter a name." })
        .trim()
        .min(1, "Enter a name.")
        .max(120, "That name is too long.")
        .regex(/^\P{Cc}*$/u, "That name has characters we can't use."),
      email: emailField,
      role: z.enum(["salesperson", "approver"], { error: "Choose a role." }),
    })
    .strict(),
});

export type LoginRequest = z.infer<typeof loginSchema>;
export type CheckLinkRequest = z.infer<typeof checkLinkSchema>;
export type SetPasswordRequest = z.infer<typeof setPasswordSchema>;
export type IdRequest = z.infer<typeof idSchema>;
export type ResendInviteRequest = z.infer<typeof resendInviteSchema>;
export type SendProposalRequest = z.infer<typeof sendProposalSchema>;
export type InviteUserRequest = z.infer<typeof inviteUserSchema>;

/* Proposals */

/** Characters Postgres or a prompt can't use. Tabs and line breaks are fine. */
// eslint-disable-next-line no-control-regex
const unusable = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/** An omitted field is left alone; an empty one is cleared. Messages name the field, because only one is shown. */
const intakeText = (label: string, max: number) =>
  z
    .string(`${label} must be text.`)
    .max(max, `${label} can have up to ${max.toLocaleString("en")} characters.`)
    .refine((value) => !unusable.test(value), `${label} has characters we can't use.`)
    .transform((value) => value.trim() || null)
    .nullable()
    .optional();

/** The latest day it can be anywhere (UTC+14), so a user ahead of the server can still enter their own today. */
const latestToday = () => new Date(Date.now() + 14 * 60 * 60 * 1000).toISOString().slice(0, 10);

/** The salesperson's name isn't here, because it always comes from their account. */
export const intakeSchema = z
  .object({
    clientName: intakeText("Client name", 200),
    clientEmail: intakeText("Client email", 254).pipe(z.email("Enter a valid client email.").nullable().optional()),
    companyName: intakeText("Company name", 200),
    dateOfCall: intakeText("Date of call", 10).pipe(
      z.iso
        .date("Enter a valid date of call.")
        .refine((value) => value <= latestToday(), "Date of call can't be in the future.")
        .nullable()
        .optional(),
    ),
    clientNeedsSummary: intakeText("Client needs", 5000),
    projectScope: intakeText("Project scope", 5000),
    goalsAndObjectives: intakeText("Goals and objectives", 5000),
    recommendedServices: intakeText("Services or deliverables", 5000),
    proposedTimeline: intakeText("Timeline", 2000),
    estimatedPricing: intakeText("Pricing", 2000),
  })
  .strict();

export const createProposalSchema = noInputSchema.extend({ body: intakeSchema });
export const updateIntakeSchema = idSchema.extend({ body: intakeSchema });

/** The last row of the previous page: when it was updated, then its ID. */
export const listProposalsSchema = noInputSchema.extend({
  query: z
    .object({
      cursor: z
        .string()
        .transform((value) => value.split("_"))
        .pipe(z.tuple([z.iso.datetime(), z.uuid()], "That page address isn't valid."))
        .transform(([updatedAt, id]) => ({ updatedAt: new Date(updatedAt), id }))
        .optional(),
      status: z.enum(proposalStatus.enumValues, "That status isn't valid.").optional(),
    })
    .strict(),
});

export const getProposalSchema = idSchema.extend({
  query: z
    .object({ version: z.string().regex(/^[1-9]\d{0,5}$/, "That version isn't valid.").transform(Number).optional() })
    .strict(),
});

export type GetProposalRequest = z.infer<typeof getProposalSchema>;
export type CreateProposalRequest = z.infer<typeof createProposalSchema>;
export type UpdateIntakeRequest = z.infer<typeof updateIntakeSchema>;
export type ListProposalsRequest = z.infer<typeof listProposalsSchema>;
export type Intake = CreateProposalRequest["body"];

/* Supporting material */

export const materialLimits = { fileBytes: 4 * 1024 * 1024, characters: 100_000, items: 10, totalCharacters: 300_000 };

const materialParams = z
  .object({ id: z.uuid("That address isn't valid."), materialId: z.uuid("That address isn't valid.") })
  .strict();

const pastedText = {
  body: z
    .object({
      text: z
        .string("Paste some text.")
        .refine((value) => !unusable.test(value), "That text has characters we can't use.")
        .trim()
        .min(1, "Paste some text."),
    })
    .strict(),
};

const uploadedFile = {
  query: z
    .object({
      filename: z
        .string("The file needs a name.")
        .trim()
        .min(1, "The file needs a name.")
        .max(200, "That file name is too long.")
        .regex(/^[^\p{Cc}/\\]*$/u, "That file name has characters we can't use."),
    })
    .strict(),
  body: z.instanceof(Buffer, { error: "That file is empty." }).refine((data) => data.length > 0, "That file is empty."),
};

export const pasteMaterialSchema = idSchema.extend(pastedText);
export const uploadMaterialSchema = idSchema.extend(uploadedFile);

/** A call note fills the form before there is a proposal, so it names none. */
export const pasteNoteSchema = noInputSchema.extend(pastedText);
export const uploadNoteSchema = noInputSchema.extend(uploadedFile);
export type PasteNoteRequest = z.infer<typeof pasteNoteSchema>;
export type UploadNoteRequest = z.infer<typeof uploadNoteSchema>;

export const materialSchema = noInputSchema.extend({ params: materialParams });

export const decideMaterialSchema = noInputSchema.extend({
  params: materialParams,
  body: z.object({ kept: z.boolean("Choose keep or remove.") }).strict(),
});

export type PasteMaterialRequest = z.infer<typeof pasteMaterialSchema>;
export type UploadMaterialRequest = z.infer<typeof uploadMaterialSchema>;
export type MaterialRequest = z.infer<typeof materialSchema>;
export type DecideMaterialRequest = z.infer<typeof decideMaterialSchema>;

export const generateSchema = idSchema.extend({
  /** Confirms that an existing draft can be replaced. */
  body: z.object({ replace: z.boolean().default(false) }).strict(),
});
export type GenerateRequest = z.infer<typeof generateSchema>;

/* Sections */

const sectionParams = z
  .object({ id: z.uuid("That address isn't valid."), kind: z.enum(sectionKind.enumValues, "That address isn't valid.") })
  .strict();

/** The revision the person was looking at. */
const revision = z.int("Reload the page and try again.").positive("Reload the page and try again.");

const plainText = (label: string, max: number) =>
  z
    .string(`${label} must be text.`)
    .refine((value) => !unusable.test(value), `${label} has characters we can't use.`)
    .trim()
    .max(max, `${label} can have up to ${max.toLocaleString("en")} characters.`);

export const updateSectionSchema = noInputSchema.extend({
  params: sectionParams,
  body: z.object({ content: plainText("A section", 6000).min(1, "A section can't be empty."), revision }).strict(),
});

/** Parts of the proposal that come straight from the intake, so they can be edited but not regenerated (FR-7). */
export const termFields = { timeline: "proposedTimeline", pricing: "estimatedPricing" } as const;

export const updateTermSchema = noInputSchema.extend({
  params: z
    .object({ id: z.uuid("That address isn't valid."), term: z.enum(["timeline", "pricing"], "That address isn't valid.") })
    .strict(),
  body: z
    .object({
      content: plainText("This section", 2000).min(1, "A section can't be empty."),
      /** The text the person started from. */
      previous: z.string("Reload the page and try again.").nullable(),
    })
    .strict(),
});
export type UpdateTermRequest = z.infer<typeof updateTermSchema>;

export const regenerateSectionSchema = noInputSchema.extend({
  params: sectionParams,
  body: z
    .object({
      instruction: plainText("An instruction", 1000)
        .transform((value) => value || null)
        .default(null),
    })
    .strict(),
});

/** Names the warning by its text. Null confirms text that was written before the inputs changed. */
export const checkWarningSchema = noInputSchema.extend({
  params: sectionParams,
  body: z.object({ warning: z.string("Choose a warning.").min(1).max(5000).nullable(), revision }).strict(),
});
export type CheckWarningRequest = z.infer<typeof checkWarningSchema>;

const conflictText = z.string("Choose a warning.").max(5000);
export const checkConflictSchema = idSchema.extend({
  body: z
    .object({ field: conflictText, formValue: conflictText, materialValue: conflictText, source: conflictText })
    .strict(),
});
export type CheckConflictRequest = z.infer<typeof checkConflictSchema>;

/** Ends the comparison between a section's current and regenerated text. */
export const chooseTextSchema = noInputSchema.extend({
  params: sectionParams,
  body: z.object({ choice: z.enum(["keep", "discard"], "Choose which text to keep."), revision }).strict(),
});

/* Approval */

export const submitSchema = idSchema.extend({
  /** Can be left out when only one person could approve it. */
  body: z.object({ approverId: z.uuid("Choose an approver.").optional() }).strict().optional(),
});
export type SubmitRequest = z.infer<typeof submitSchema>;

export const askApproverSchema = idSchema.extend({
  body: z
    .object({ approvalId: z.uuid("Reload the page and try again."), approverId: z.uuid("Choose an approver.") })
    .strict(),
});
export type AskApproverRequest = z.infer<typeof askApproverSchema>;

export const decideApprovalSchema = idSchema.extend({
  body: z
    .object({
      /** The submission the approver was reading. */
      approvalId: z.uuid("Reload the page and try again."),
      decision: z.enum(approvalDecision.enumValues, "Choose approve or request changes."),
      comment: plainText("A comment", 2000)
        .transform((value) => value || null)
        .nullable()
        .default(null),
    })
    .strict()
    .refine(({ decision, comment }) => decision === "approved" || comment !== null, {
      path: ["comment"],
      message: "Say what needs to change.",
    }),
});
export type DecideApprovalRequest = z.infer<typeof decideApprovalSchema>;

/* Client response */

export const clientLinkSchema = checkLinkSchema;

export const clientDecisionSchema = noInputSchema.extend({
  body: z
    .object({
      token,
      decision: z.enum(clientDecision.enumValues, "Choose accept or decline."),
      comment: plainText("A comment", 2000)
        .transform((value) => value || null)
        .nullable()
        .default(null),
    })
    .strict(),
});
export type ClientLinkRequest = z.infer<typeof clientLinkSchema>;
export type ClientDecisionRequest = z.infer<typeof clientDecisionSchema>;

export type UpdateSectionRequest = z.infer<typeof updateSectionSchema>;
export type RegenerateSectionRequest = z.infer<typeof regenerateSectionSchema>;
export type ChooseTextRequest = z.infer<typeof chooseTextSchema>;

/* Overview */

export const performancePeriods = ["week", "month", "year"] as const;

export const getPerformanceSchema = noInputSchema.extend({
  query: z.object({ period: z.enum(performancePeriods, "That period isn't valid.").default("month") }).strict(),
});
export type GetPerformanceRequest = z.infer<typeof getPerformanceSchema>;

/* Activity */

export const activityFilters = ["all", "proposals", "accounts", "failures"] as const;

/** The cursor is the ID of the last entry on the previous page. */
export const listActivitySchema = noInputSchema.extend({
  query: z
    .object({
      cursor: z.uuid("That page address isn't valid.").optional(),
      filter: z.enum(activityFilters, "That filter isn't valid.").default("all"),
    })
    .strict(),
});

export type ListActivityRequest = z.infer<typeof listActivitySchema>;
