"use client";

import { Menu } from "lucide-react";
import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { isActive, navItems } from "./nav-items";
import { SidebarContent } from "./sidebar-content";

export function TopBar({ account }: { account: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const page = navItems.find((item) => isActive(item, pathname));

  return (
    <header className="sticky top-0 z-40 flex h-[70px] items-center gap-3 border-b border-line bg-canvas px-4 lg:px-8">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant="secondary" size="icon" className="lg:hidden" aria-label="Open menu">
            <Menu />
          </Button>
        </SheetTrigger>
        <SheetContent title="Menu">
          <SidebarContent account={account} onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
      <p className="font-medium">{page?.label}</p>
    </header>
  );
}
