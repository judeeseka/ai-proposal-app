"use client";

import { Upload } from "lucide-react";
import { type ChangeEvent, useId, useRef, useState } from "react";
import { FormError } from "@/components/common/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MAX_FILE_BYTES, MAX_ITEM_CHARACTERS } from "../utils";

type Source = { pending: boolean; error: unknown };
type Props = {
  disabled: boolean;
  paste: Source & { action: string; busyLabel: string };
  upload: Source & { busyLabel: string };
  /** Call clear once the text is used, so a failure keeps it. */
  onText: (text: string, clear: () => void) => void;
  onFile: (file: File) => void;
  /** Called when a file is chosen, before it is checked. */
  onChoose: () => void;
};

/** Takes pasted text or one file, within the limits the server also checks. */
export function TextOrFile({ disabled, paste, upload, onText, onFile, onChoose }: Props) {
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [fileProblem, setFileProblem] = useState("");
  const busy = disabled || paste.pending || upload.pending;
  const tooLong = text.trim().length > MAX_ITEM_CHARACTERS;

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Cleared so the same file can be chosen again after a problem.
    event.target.value = "";
    if (!file) return;
    onChoose();
    const problem = file.size > MAX_FILE_BYTES ? "is larger than 4 MB." : file.size === 0 ? "is empty." : "";
    setFileProblem(problem && `${file.name} ${problem}`);
    if (!problem) onFile(file);
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-text`}>Paste text</Label>
        <Textarea
          id={`${id}-text`}
          value={text}
          disabled={busy}
          aria-invalid={tooLong}
          aria-describedby={tooLong ? `${id}-long` : undefined}
          onChange={(event) => setText(event.target.value)}
        />
        {tooLong && (
          <p id={`${id}-long`} className="text-[13px] text-danger">
            You can add up to {MAX_ITEM_CHARACTERS.toLocaleString("en")} characters at once. This has{" "}
            {text.trim().length.toLocaleString("en")}.
          </p>
        )}
        <FormError error={paste.error} />
        <Button
          variant="secondary"
          className="justify-self-start"
          disabled={busy || tooLong || !text.trim()}
          onClick={() => onText(text, () => setText(""))}
        >
          {paste.pending ? paste.busyLabel : paste.action}
        </Button>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-file`}>Upload a file</Label>
        <Input
          ref={fileInput}
          id={`${id}-file`}
          type="file"
          accept=".txt,.md,.pdf"
          className="sr-only"
          tabIndex={-1}
          disabled={busy}
          onChange={choose}
        />
        <p id={`${id}-rules`} className="text-[13px] text-ink-muted">
          TXT, MD or PDF, up to 4 MB. Scanned pages can&apos;t be read.
        </p>
        <Button
          variant="secondary"
          className="justify-self-start"
          disabled={busy}
          aria-describedby={`${id}-rules`}
          onClick={() => fileInput.current?.click()}
        >
          <Upload aria-hidden />
          {upload.pending ? upload.busyLabel : "Choose file"}
        </Button>
        <p role="alert" className="text-[13px] wrap-anywhere text-danger empty:hidden">
          {fileProblem}
        </p>
        <FormError error={upload.error} />
      </div>
    </div>
  );
}
