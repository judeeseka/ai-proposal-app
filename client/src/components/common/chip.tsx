import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const tones = {
  neutral: "bg-muted-surface text-ink-muted",
  success: "bg-muted-surface text-success",
  warning: "bg-warning-soft text-warning",
  accent: "bg-accent-soft text-accent-strong",
  info: "bg-info-soft text-info",
  danger: "bg-muted-surface text-danger",
};

export function Chip({ tone = "neutral", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return (
    <span className={cn("inline-flex h-6 items-center rounded-md px-2 text-[11px] font-medium", tones[tone])}>
      {children}
    </span>
  );
}
