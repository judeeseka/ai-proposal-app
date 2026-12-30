"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Card } from "@/components/common/card";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { useLeaveWarning } from "@/hooks/use-leave-warning";
import { useDecideApproval } from "../hooks/use-proposal-mutations";
import type { Decision } from "../types";
import { decisionFormSchema } from "../utils";

/** Approves the proposal or returns it to its owner (FR-16). */
export function ReviewPanel({ proposalId, approvalId }: { proposalId: string; approvalId: string }) {
  const decide = useDecideApproval(proposalId, approvalId);
  const form = useForm({ resolver: zodResolver(decisionFormSchema), defaultValues: { comment: "" } });
  useLeaveWarning(form.formState.isDirty && !decide.isSuccess);
  const busy = decide.isPending || decide.isSuccess;

  const answer = (decision: Decision) =>
    form.handleSubmit(({ comment }) => {
      if (decision === "changes_requested" && !comment) {
        form.setError("comment", { message: "Say what needs to change." }, { shouldFocus: true });
        return;
      }
      decide.mutate({ decision, comment });
    });

  return (
    <Card title="Your decision" description="Read the whole proposal first. Approving it lets the owner send it to the client.">
      <Form {...form}>
        {/* Enter adds a line, and each button says what it does, so nothing is submitted by accident. */}
        <form noValidate className="grid gap-4" onSubmit={(event) => event.preventDefault()}>
          <FormField
            control={form.control}
            name="comment"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Comment</FormLabel>
                <FormControl describedBy>
                  <Textarea className="min-h-24" {...field} />
                </FormControl>
                <FormDescription>Needed when you request changes. The owner can read it.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="dark" disabled={busy} onClick={answer("approved")}>
              Approve
            </Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={answer("changes_requested")}>
              Request changes
            </Button>
          </div>
        </form>
      </Form>
    </Card>
  );
}
