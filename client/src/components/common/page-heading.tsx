import type { ReactNode } from "react";

type Props = { title: string; description: string; actions?: ReactNode };

export function PageHeading({ title, description, actions }: Props) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[28px] leading-[34px] font-bold">{title}</h1>
        <p className="mt-1 text-ink-muted">{description}</p>
      </div>
      {actions}
    </div>
  );
}
