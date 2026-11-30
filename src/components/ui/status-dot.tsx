import { cn } from "@/lib/utils";

/**
 * Ledger status label: a small colored dot plus the label in normal text color.
 * The dot carries the hue (bg-status-* token); the text always passes contrast.
 */
export function StatusDot({
  dotClassName,
  className,
  children,
}: {
  /** A bg-status-* (or other bg token) class for the dot. */
  dotClassName: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-[13px] whitespace-nowrap text-foreground", className)}>
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", dotClassName)} />
      {children}
    </span>
  );
}
