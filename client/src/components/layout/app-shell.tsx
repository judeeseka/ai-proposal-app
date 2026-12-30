import type { ReactNode } from "react";
import { SidebarContent } from "./sidebar-content";
import { TopBar } from "./top-bar";

/** Fixed sidebar from 1024px. Below that, the same content opens as a drawer from the top bar. */
export function AppShell({ account, children }: { account: ReactNode; children: ReactNode }) {
  return (
    <>
      <a
        href="#content"
        className="sr-only z-50 rounded-control bg-surface px-4 py-2 focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
      >
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 hidden w-[212px] overflow-y-auto border-r border-line bg-surface lg:block">
        <SidebarContent account={account} />
      </aside>
      <div className="lg:pl-[212px]">
        <TopBar account={account} />
        <main id="content" tabIndex={-1} className="mx-auto grid max-w-7xl gap-6 p-4 outline-none lg:p-8">
          {children}
        </main>
      </div>
    </>
  );
}
