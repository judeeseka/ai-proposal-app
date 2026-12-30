"use client";

import { Copy } from "lucide-react";
import { useId, useRef } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCreateResetLink } from "../hooks/use-user-mutations";
import type { User } from "../types";

export function ResetLinkDialog({ user }: { user: User }) {
  const create = useCreateResetLink();
  const inputId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const url = create.data?.url ?? "";

  const copy = () =>
    navigator.clipboard.writeText(url).then(
      () => toast.success("Link copied."),
      () => toast.error("Copying was blocked. Select the link and copy it."),
    );

  return (
    <>
      <Button
        ref={trigger}
        variant="secondary"
        onClick={() => create.mutate(user)}
        disabled={create.isPending}
        aria-label={`Reset link for ${user.name}`}
      >
        {create.isPending ? "Creating…" : "Reset link"}
      </Button>
      {/* Closing clears the link from memory. */}
      <Dialog open={create.isSuccess} onOpenChange={(open) => !open && create.reset()}>
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Reset link for {user.name}</DialogTitle>
            <DialogDescription>
              Share this privately with them only. Anyone with the link can set the password. It works once, expires in 1
              hour and won&apos;t be shown again.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor={inputId}>Link</Label>
            <Input id={inputId} readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => create.reset()}>
              Done
            </Button>
            <Button onClick={copy}>
              <Copy aria-hidden />
              Copy link
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
