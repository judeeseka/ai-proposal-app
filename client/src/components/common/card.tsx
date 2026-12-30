import { type ReactNode, useId } from "react";

type Props = { title: string; description?: string; children: ReactNode };

export function Card({ title, description, children }: Props) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid min-w-0 gap-4 rounded-card border border-line bg-surface p-4 sm:p-5">
      <div>
        <h2 id={id} className="text-base font-semibold">
          {title}
        </h2>
        {description && <p className="mt-1 text-[13px] text-ink-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}
