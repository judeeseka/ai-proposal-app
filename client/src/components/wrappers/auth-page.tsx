import type { ReactNode } from "react";
import { Logo } from "@/components/common/logo";

export function AuthPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-md content-center gap-6 px-4 py-10">
      <Logo />
      <div className="grid gap-5 rounded-card border border-line bg-surface p-5 sm:p-8">
        <h1 className="text-[28px] leading-[34px] font-bold">{title}</h1>
        {children}
      </div>
    </main>
  );
}
