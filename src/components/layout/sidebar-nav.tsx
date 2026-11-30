"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "@/components/layout/nav-config";
import { cn } from "@/lib/utils";

type Props = {
  slug: string;
  isAllView: boolean;
  onNavigate?: () => void;
};

/** Nav items are 36px (44px below md); active = gold text + 2px gold bar on the item's left edge. */
export function SidebarNav({ slug, isAllView, onNavigate }: Props) {
  const pathname = usePathname();

  return (
    <nav aria-label="Main" className="flex flex-col gap-4">
      {NAV.map((group, i) => {
        const items = group.items.filter((item) => !(isAllView && item.workspaceOnly));
        if (items.length === 0) return null;
        return (
          <div key={group.label ?? i} className="flex flex-col">
            {group.label && <p className="type-label px-4 pb-1 text-sidebar-muted">{group.label}</p>}
            {items.map((item) => {
              const href = `/${slug}${item.href}`;
              const active = pathname === href || pathname.startsWith(`${href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-11 items-center gap-3 px-4 text-sm transition-colors outline-offset-[-2px] md:h-9",
                    active
                      ? "font-medium text-sidebar-primary before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:bg-sidebar-primary"
                      : "text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground",
                  )}
                >
                  <Icon className="size-4 shrink-0" strokeWidth={1.5} aria-hidden />
                  {item.label}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
