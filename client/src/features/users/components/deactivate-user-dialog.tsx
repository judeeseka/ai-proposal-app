"use client";

import { useState } from "react";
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
import { useDeactivateUser } from "../hooks/use-user-mutations";
import type { User } from "../types";

export function DeactivateUserDialog({ user }: { user: User }) {
  const [open, setOpen] = useState(false);
  const deactivate = useDeactivateUser();

  function change(next: boolean) {
    setOpen(next);
    if (next) deactivate.reset();
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger asChild>
        <Button variant="ghost" aria-label={`Deactivate ${user.name}`}>
          Deactivate
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Deactivate {user.name}?</DialogTitle>
          <DialogDescription>
            They will be signed out immediately and any open links will stop working. Their proposals are kept.
          </DialogDescription>
        </DialogHeader>
        <FormError error={deactivate.error} />
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button
            variant="danger"
            onClick={() => deactivate.mutate(user, { onSuccess: () => setOpen(false) })}
            disabled={deactivate.isPending}
          >
            {deactivate.isPending ? "Deactivating…" : "Deactivate"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
