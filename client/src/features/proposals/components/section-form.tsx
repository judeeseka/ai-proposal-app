"use client";

import { useState } from "react";
import { useUpdateSection } from "../hooks/use-proposal-mutations";
import type { Section } from "../types";
import { MAX_SECTION_CHARACTERS, sectionLabels } from "../utils";
import { TextForm } from "./text-form";

type Props = { proposalId: string; section: Section; disabled: boolean; onClose: () => void };

export function SectionForm({ proposalId, section, disabled, onClose }: Props) {
  // Fixed when editing starts, so a change made elsewhere is refused instead of overwritten.
  const [revision] = useState(section.revision);
  const save = useUpdateSection(proposalId, section.kind);
  return (
    <TextForm
      label={sectionLabels[section.kind]}
      content={section.content}
      max={MAX_SECTION_CHARACTERS}
      saving={save.isPending}
      error={save.error}
      disabled={disabled}
      onSave={(content) => save.mutate({ content, revision }, { onSuccess: onClose })}
      onClose={onClose}
    />
  );
}
