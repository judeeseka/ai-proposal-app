import { useId } from "react";
import { Button } from "@/components/ui/button";

type Props = { label: string; text: string; onChoose: (useNote: boolean) => void };

/** What the note says, under a field that already has other text. The field stays as it is until someone chooses. */
export function NoteSuggestion({ label, text, onChoose }: Props) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid min-w-0 gap-2 rounded-control border border-line p-3">
      <p id={id} className="text-xs font-medium text-ink-muted">
        From the note
      </p>
      <p className="max-h-60 overflow-y-auto wrap-anywhere whitespace-pre-line">{text}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" aria-label={`Use note's text for ${label}`} onClick={() => onChoose(true)}>
          Use note&apos;s text
        </Button>
        <Button type="button" variant="ghost" aria-label={`Keep current text for ${label}`} onClick={() => onChoose(false)}>
          Keep current text
        </Button>
      </div>
    </section>
  );
}
