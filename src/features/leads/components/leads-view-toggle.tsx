"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Kanban, Table2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** Table ⇄ Board, keeping the current filters. */
export function LeadsViewToggle({ ws, view }: { ws: string; view: "table" | "board" }) {
  const params = useSearchParams();
  const qs = params.toString() ? `?${params.toString()}` : "";
  const item = (active: boolean) =>
    cn(
      "inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-sm transition-colors",
      active ? "bg-background font-medium shadow-xs" : "text-muted-foreground hover:text-foreground",
    );

  return (
    <div role="tablist" aria-label="Leads view" className="inline-flex rounded-md bg-muted p-0.5">
      <Link role="tab" aria-selected={view === "table"} href={`/${ws}/leads${qs}`} className={item(view === "table")}>
        <Table2 className="size-4" /> Table
      </Link>
      <Link role="tab" aria-selected={view === "board"} href={`/${ws}/leads/board${qs}`} className={item(view === "board")}>
        <Kanban className="size-4" /> Board
      </Link>
    </div>
  );
}
