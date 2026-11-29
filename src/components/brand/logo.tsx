import { cn } from "@/lib/utils";

export function Logo({ className, withText = true }: { className?: string; withText?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <span
        aria-hidden
        className="grid size-7 place-items-center rounded-md bg-[#1c1c1c] text-sm font-bold text-[#b8975a] ring-1 ring-[#b8975a]/40"
      >
        H
      </span>
      {withText && (
        <span>
          Hunar <span className="text-gold font-medium">CRM</span>
        </span>
      )}
    </span>
  );
}
