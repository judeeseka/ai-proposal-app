import { z } from "zod";

export const responseFormSchema = z.object({
  comment: z.string().trim().max(2000, "A comment can have up to 2,000 characters."),
});
export type ResponseForm = z.infer<typeof responseFormSchema>;
