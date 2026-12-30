import { z } from "zod";

export const loginFormSchema = z.object({
  email: z.string().trim().pipe(z.email("Enter a valid email address.")),
  password: z.string().min(1, "Enter your password."),
});

export const passwordFormSchema = z
  .object({
    password: z.string().min(12, "Use at least 12 characters.").max(200, "Use at most 200 characters."),
    confirm: z.string(),
  })
  .refine((form) => form.password === form.confirm, {
    path: ["confirm"],
    message: "The two passwords don't match.",
  });

export type LoginForm = z.infer<typeof loginFormSchema>;
export type PasswordForm = z.infer<typeof passwordFormSchema>;
