import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = { title: string; message: string; referenceId?: string; onRetry: () => void; busy?: boolean };

export function ErrorState({ title, message, referenceId, onRetry, busy }: Props) {
  return (
    <div
      role="alert"
      className="grid justify-items-center gap-2 rounded-card border border-line bg-surface px-6 py-16 text-center"
    >
      <TriangleAlert aria-hidden className="size-6 text-danger" />
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="max-w-sm text-ink-muted">{message}</p>
      {referenceId && <p className="text-xs wrap-anywhere text-ink-muted">Reference: {referenceId}</p>}
      <Button variant="secondary" className="mt-2" onClick={onRetry} disabled={busy}>
        Try again
      </Button>
    </div>
  );
}
