"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Card } from "@/components/common/card";
import { FormError } from "@/components/common/form-error";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { useLeaveWarning } from "@/hooks/use-leave-warning";
import { useCurrentUser } from "@/providers/current-user-provider";
import { useCreateProposal } from "../hooks/use-proposal-mutations";
import { type IntakeForm, intakeFormSchema, toForm } from "../utils";
import { IntakeFields } from "./intake-fields";

export function NewProposalForm() {
  const router = useRouter();
  const user = useCurrentUser();
  const create = useCreateProposal();
  const form = useForm<IntakeForm>({
    resolver: zodResolver(intakeFormSchema),
    defaultValues: toForm({ salespersonName: user.name }),
  });
  // Stays busy while the next page opens, so a second click can't create a second proposal.
  const busy = create.isPending || create.isSuccess;
  useLeaveWarning(form.formState.isDirty && !busy);

  return (
    <Form {...form}>
      <form
        noValidate
        className="grid max-w-3xl gap-4"
        onSubmit={form.handleSubmit((values) =>
          create.mutate(values, { onSuccess: ({ id }) => router.push(`/dashboard/proposals/${id}`) }),
        )}
      >
        <Card title="Intake" description="Save at any point. Every field is needed before Claude writes the draft.">
          <IntakeFields control={form.control} />
          <FormError error={create.error} />
          <Button type="submit" variant="dark" className="justify-self-start" disabled={busy}>
            {busy ? "Saving…" : "Save and continue"}
          </Button>
        </Card>
      </form>
    </Form>
  );
}
