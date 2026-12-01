"use client";

import { useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Check, ChevronsUpDown, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ALL_WORKSPACES, WORKSPACE_COOKIE, switchWorkspacePath } from "@/lib/workspace";
import { cn } from "@/lib/utils";

export type SwitcherWorkspace = { slug: string; name: string; handle: string; color: string };

type Props = { workspaces: SwitcherWorkspace[]; currentSlug: string };

export function WorkspaceSwitcher({ workspaces, currentSlug }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const current = workspaces.find((w) => w.slug === currentSlug);

  function select(slug: string) {
    if (slug === currentSlug) return;
    document.cookie = `${WORKSPACE_COOKIE}=${encodeURIComponent(slug)}; path=/; max-age=31536000; samesite=lax`;
    startTransition(() => router.push(switchWorkspacePath(pathname, slug)));
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className={cn("min-w-0 max-w-[16rem] shrink justify-between gap-2 px-3", pending && "opacity-70")}
          aria-label="Switch workspace"
        >
          <span className="flex min-w-0 items-center gap-2">
            {current ? <Dot color={current.color} /> : <Layers className="size-4 text-muted-foreground" />}
            <span className="truncate text-sm font-medium">{current ? `@${current.handle}` : "All workspaces"}</span>
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel className="type-label">Instagram pages</DropdownMenuLabel>
        {workspaces.map((w) => (
          <DropdownMenuItem key={w.slug} onSelect={() => select(w.slug)} className="gap-2">
            <Dot color={w.color} />
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm">@{w.handle}</span>
              <span className="truncate text-xs text-muted-foreground">{w.name}</span>
            </span>
            {w.slug === currentSlug && <Check className="ml-auto size-4" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => select(ALL_WORKSPACES)} className="gap-2">
          <Layers className="size-4 text-muted-foreground" />
          All workspaces
          {currentSlug === ALL_WORKSPACES && <Check className="ml-auto size-4" />}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Dot({ color }: { color: string }) {
  return <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />;
}
