import { DraftText } from "@/components/common/draft-text";
import { Notice } from "@/components/common/notice";
import type { Section } from "../types";
import { CheckButton } from "./check-button";

type Props = Pick<Section, "content" | "warnings"> & {
  disabled?: boolean;
  /** Left out where warnings can only be read. */
  onCheck?: (message: string) => void;
};

/** A section's text under anything still to settle. */
export function SectionText({ content, warnings, disabled = false, onCheck }: Props) {
  return (
    <>
      {warnings
        .filter(({ checked }) => !checked)
        .map(({ message }) => (
          <Notice key={message}>
            {message}
            {onCheck && (
              <div>
                <CheckButton about={message} disabled={disabled} onCheck={() => onCheck(message)} />
              </div>
            )}
          </Notice>
        ))}
      <DraftText content={content} />
    </>
  );
}
