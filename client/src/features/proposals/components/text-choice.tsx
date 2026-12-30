"use client";

import { type ReactNode, useId } from "react";
import { Button } from "@/components/ui/button";
import { useChooseText } from "../hooks/use-proposal-mutations";
import type { Section } from "../types";
import { sectionLabels } from "../utils";
import { SectionText } from "./section-text";

function Side({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid min-w-0 content-start gap-3 rounded-control border border-line p-3">
      <p id={id} className="text-xs font-medium text-ink-muted">
        {title}
      </p>
      {children}
    </section>
  );
}

/** Shows both texts until one is chosen (FR-13). */
export function TextChoice({ proposalId, section, disabled }: { proposalId: string; section: Section; disabled: boolean }) {
  const choose = useChooseText(proposalId, section.kind);
  const busy = disabled || choose.isPending;
  const label = sectionLabels[section.kind];
  const pick = (choice: "keep" | "discard") => choose.mutate({ choice, revision: section.revision });

  return (
    <div className="grid min-w-0 gap-3">
      <div className="grid gap-3 @lg:grid-cols-2">
        <Side title="Current text">
          <SectionText content={section.content} warnings={section.warnings} />
        </Side>
        <Side title="New text">
          <SectionText content={section.candidateContent ?? ""} warnings={section.candidateWarnings} />
        </Side>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} aria-label={`Use new text for ${label}`} onClick={() => pick("keep")}>
          Use new text
        </Button>
        <Button
          variant="secondary"
          disabled={busy}
          aria-label={`Keep current text for ${label}`}
          onClick={() => pick("discard")}
        >
          Keep current text
        </Button>
      </div>
    </div>
  );
}
