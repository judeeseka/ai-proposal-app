import { z } from "zod";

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
        .min(12, "Use at least 12 characters.")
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
export type InviteUserRequest = z.infer<typeof inviteUserSchema>;
