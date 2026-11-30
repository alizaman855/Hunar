import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/* Small ledger building blocks shared by the sales pages (quotes, samples, orders, suppliers). */

/** Empty state: hairline-circle icon, section title, one muted line, optional secondary action. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-3 rounded-lg border bg-card px-6 py-10 text-center", className)}>
      <span className="inline-flex size-10 items-center justify-center rounded-full border border-border">
        <Icon aria-hidden className="size-[18px] text-muted-foreground" />
      </span>
      <div>
        <h2 className="type-section-title">{title}</h2>
        <p className="mt-1 max-w-[360px] text-sm text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  );
}

/** One fact in a `<dl>` grid: small uppercase label over the value. `tone="key"` is the card's one gold figure. */
export function Fact({
  label,
  children,
  tone,
  className,
}: {
  label: string;
  children: React.ReactNode;
  tone?: "key" | "bad" | "muted";
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="type-label">{label}</dt>
      <dd
        className={cn(
          "mt-1 text-[15px] font-medium tabular-nums",
          tone === "key" && "text-gold",
          tone === "bad" && "text-destructive",
          tone === "muted" && "text-muted-foreground",
        )}
      >
        {children}
      </dd>
    </div>
  );
}

/** Hairline segmented control (filter tabs). Active = raised fill + foreground text, never filled gold. */
export const segmentRail = "inline-flex max-w-full flex-wrap gap-0.5 rounded-md border border-border bg-card p-0.5";
export const segmentItem = (active: boolean) =>
  cn(
    "inline-flex h-10 items-center gap-1.5 rounded-sm px-3 text-[13px] transition-colors md:h-8 md:px-2.5",
    active ? "bg-raised font-medium text-foreground" : "text-muted-foreground hover:bg-raised hover:text-foreground",
  );
