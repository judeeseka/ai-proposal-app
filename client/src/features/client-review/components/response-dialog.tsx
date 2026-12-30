import { zodResolver } from "@hookform/resolvers/zod";
import type { ReactNode } from "react";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/common/form-error";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { useRespond } from "../hooks/use-review-mutations";
import type { ClientDecision } from "../types";
import { type ResponseForm, responseFormSchema } from "../utils";

const wording = {
  accepted: {
    title: "Accept this proposal?",
    description: "We'll let the team know and send you an agreement. You can't change your answer here afterwards.",
    label: "Comment (optional)",
    confirm: "Accept",
  },
  declined: {
    title: "Decline this proposal?",
    description: "We'll let the team know. You can't change your answer here afterwards.",
    label: "Reason (optional)",
    confirm: "Decline",
  },
};

type Props = { decision: ClientDecision; token: string; trigger: ReactNode };

/** Stays open if saving fails. Success replaces the whole panel, which closes it. */
export function ResponseDialog({ decision, token, trigger }: Props) {
  const respond = useRespond(token);
  const form = useForm<ResponseForm>({ resolver: zodResolver(responseFormSchema), defaultValues: { comment: "" } });
  const { title, description, label, confirm } = wording[decision];

  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            noValidate
            className="grid gap-4"
            onSubmit={form.handleSubmit(({ comment }) => respond.mutate({ decision, comment }))}
          >
            <FormField
              control={form.control}
              name="comment"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{label}</FormLabel>
                  <FormControl>
                    <Textarea className="min-h-24" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormError error={respond.error} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="secondary">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" variant={decision === "accepted" ? "primary" : "danger"} disabled={respond.isPending}>
                {respond.isPending ? "Saving…" : confirm}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
