import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Ledger empty state for the outreach pages: hairline-circle icon, section title,
 * one muted line and an optional secondary action. (Candidate for components/ui.)
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  bordered = true,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description: React.ReactNode;
  action?: React.ReactNode;
  /** false when it sits inside an existing bordered card. */
  bordered?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 px-6 py-10 text-center whitespace-normal",
        bordered && "rounded-lg border border-border bg-card",
        className,
      )}
    >
      <span className="inline-flex size-10 items-center justify-center rounded-full border border-border">
        <Icon size={18} aria-hidden className="text-muted-foreground" />
      </span>
      <div>
        <h3 className="type-section-title">{title}</h3>
        <p className="mx-auto mt-1 max-w-[360px] text-sm text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  );
}
