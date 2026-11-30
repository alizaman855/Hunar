"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

/** Below md the sidebar becomes a drawer (same dark rail, 44px items). */
export function MobileNav({ slug, isAllView }: { slug: string; isAllView: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu">
          <Menu className="size-[18px]" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className="w-72 gap-0 overflow-y-auto border-sidebar-border bg-sidebar p-0 text-sidebar-foreground [&>button]:text-sidebar-muted"
      >
        <SheetHeader className="px-4 pt-5 pb-4">
          <SheetTitle className="text-sidebar-foreground">
            <Logo />
          </SheetTitle>
        </SheetHeader>
        <div className="pb-6">
          <SidebarNav slug={slug} isAllView={isAllView} onNavigate={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
