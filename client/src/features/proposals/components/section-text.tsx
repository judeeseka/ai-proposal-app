import { Notice } from "@/components/common/notice";
import type { Section } from "../types";
import { DraftText } from "./draft-text";

/** A section's text under anything a person should check. */
export function SectionText({ content, warnings }: Pick<Section, "content" | "warnings">) {
  return (
    <>
      {warnings.map(({ message }) => (
        <Notice key={message}>{message}</Notice>
      ))}
      <DraftText content={content} />
    </>
  );
}
