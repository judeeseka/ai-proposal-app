import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type Props = { icon: LucideIcon; title: string; children: ReactNode };

export function EmptyState({ icon: Icon, title, children }: Props) {
  return (
    <div className="grid justify-items-center gap-2 rounded-card border border-line bg-surface px-6 py-16 text-center">
      <Icon aria-hidden className="size-6 text-accent" />
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="max-w-sm text-ink-muted">{children}</p>
    </div>
  );
}
