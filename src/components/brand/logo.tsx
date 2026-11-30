import { cn } from "@/lib/utils";

/** HUNAR wordmark: Fraunces, tracked caps, with a short gold rule underneath. */
export function Logo({ className, rule = true }: { className?: string; rule?: boolean }) {
  return (
    <span className={cn("inline-flex flex-col items-start", className)}>
      <span className="font-display text-xl leading-none font-semibold tracking-[0.12em]">HUNAR</span>
      {rule && <span aria-hidden className="mt-2 h-px w-8 bg-gold-fill" />}
    </span>
  );
}
