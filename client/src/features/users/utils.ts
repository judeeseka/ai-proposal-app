import { toast } from "sonner";
import { z } from "zod";
import { toastApiError } from "@/lib/toast-error";
import type { Delivery } from "./types";

export const inviteFormSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(120, "That name is too long."),
  email: z.string().trim().pipe(z.email("Enter a valid email address.")),
  role: z.enum(["salesperson", "approver"]),
});

export type InviteForm = z.infer<typeof inviteFormSchema>;

/** The request can succeed while the email fails, so this reports on the email. */
export function reportDelivery(email: string, { status, error, errorRef }: Delivery) {
  if (status === "sent") toast.success(`Invite sent to ${email}.`);
  else if (status === "pending") toast(`The invite to ${email} is still being sent.`);
  else {
    toastApiError({
      message: `The invite email failed. ${error ?? ""} You can resend it from the list.`,
      referenceId: errorRef ?? undefined,
    });
  }
}
