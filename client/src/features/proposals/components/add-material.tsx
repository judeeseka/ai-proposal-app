"use client";

import { usePasteMaterial, useUploadMaterial } from "../hooks/use-proposal-mutations";
import { TextOrFile } from "./text-or-file";

export function AddMaterial({ proposalId, disabled }: { proposalId: string; disabled: boolean }) {
  const paste = usePasteMaterial(proposalId);
  const upload = useUploadMaterial(proposalId);
  return (
    <TextOrFile
      disabled={disabled}
      paste={{ pending: paste.isPending, error: paste.error, action: "Add text", busyLabel: "Adding…" }}
      upload={{ pending: upload.isPending, error: upload.error, busyLabel: "Uploading…" }}
      onText={(text, clear) => paste.mutate(text, { onSuccess: clear })}
      onFile={(file) => upload.mutate(file)}
      onChoose={upload.reset}
    />
  );
}
