"use client";

import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      position="top-right"
      closeButton
      toastOptions={{
        classNames: {
          toast: "!rounded-card !border-line !bg-surface !font-sans !text-ink",
          title: "wrap-anywhere",
          description: "!text-ink-muted wrap-anywhere",
          success: "[&_[data-icon]]:!text-success",
          error: "[&_[data-icon]]:!text-danger",
          closeButton: "!border-line !bg-surface !text-ink",
        },
      }}
    />
  );
}
