import { cn } from "@/lib/utils";

export function Logo({ className, withText = true }: { className?: string; withText?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <span
        aria-hidden
        className="grid size-7 place-items-center rounded-md bg-[#1c1c1c] pb-px font-heading text-lg leading-none text-[#b8975a] ring-1 ring-[#b8975a]/40"
      >
        H
      </span>
      {withText && (
        <span className="flex items-baseline gap-1.5">
          <span className="font-heading text-[1.4em] leading-none">Hunar</span>
          <span className="text-[0.7em] font-medium tracking-[0.12em] text-gold">CRM</span>
        </span>
      )}
    </span>
  );
}
