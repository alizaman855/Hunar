import type { LeadStatus } from "@prisma/client";
import { LEAD_STATUS_CLASS, LEAD_STATUS_LABEL } from "@/features/leads/constants";
import { cn } from "@/lib/utils";

export function StatusBadge({ status, className }: { status: LeadStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        LEAD_STATUS_CLASS[status],
        className,
      )}
    >
      {LEAD_STATUS_LABEL[status]}
    </span>
  );
}

export function FlagBadges({ doNotContact, emailBounced }: { doNotContact: boolean; emailBounced: boolean }) {
  if (!doNotContact && !emailBounced) return null;
  return (
    <span className="inline-flex gap-1">
      {doNotContact && (
        <span className="rounded bg-destructive/15 px-1.5 py-0.5 text-[10px] font-semibold text-destructive uppercase">
          DNC
        </span>
      )}
      {emailBounced && (
        <span className="rounded bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700 uppercase dark:text-orange-300">
          Bounced
        </span>
      )}
    </span>
  );
}
