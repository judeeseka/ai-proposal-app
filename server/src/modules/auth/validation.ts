import { z } from "zod";

export const emailField = z
  .string({ error: "Enter an email address." })
  .trim()
  .toLowerCase()
  .max(254, "That email address is too long.")
  .pipe(z.email("Enter a valid email address."));

export const loginBody = z.object({
  email: emailField,
  password: z.string({ error: "Enter your password." }).min(1, "Enter your password.").max(200),
});

const token = z.string({ error: "This link is incomplete." }).min(1).max(200);

export const tokenBody = z.object({ token });

export const setPasswordBody = z.object({
  token,
  password: z
    .string({ error: "Enter a password." })
    .min(12, "Use at least 12 characters.")
    .max(200, "Use at most 200 characters."),
});
