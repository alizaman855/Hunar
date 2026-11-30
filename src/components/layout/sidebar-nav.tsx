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

export function SidebarNav({ slug, isAllView, onNavigate }: Props) {
  const pathname = usePathname();

  return (
    <nav aria-label="Main" className="flex flex-col gap-5">
      {NAV.map((group, i) => {
        const items = group.items.filter((item) => !(isAllView && item.workspaceOnly));
        if (items.length === 0) return null;
        return (
          <div key={group.label ?? i} className="flex flex-col gap-0.5">
            {group.label && (
              <p className="px-3 pb-1 text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                {group.label}
              </p>
            )}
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
                    "flex items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/80 transition-colors",
                    "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    active && "bg-sidebar-accent font-medium text-sidebar-accent-foreground",
                  )}
                >
                  <Icon className={cn("size-4 shrink-0", active && "text-leather")} />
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
