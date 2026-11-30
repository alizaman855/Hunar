import type { LeadStatus } from "@prisma/client";
import { StatusDot } from "@/components/ui/status-dot";
import { LEAD_STATUS_DOT, LEAD_STATUS_LABEL } from "@/features/leads/constants";

export function StatusBadge({ status, className }: { status: LeadStatus; className?: string }) {
  return (
    <StatusDot dotClassName={LEAD_STATUS_DOT[status]} className={className}>
      {LEAD_STATUS_LABEL[status]}
    </StatusDot>
  );
}

/** Small uppercase flags; hairline outline, no fill. */
export function FlagBadges({ doNotContact, emailBounced }: { doNotContact: boolean; emailBounced: boolean }) {
  if (!doNotContact && !emailBounced) return null;
  const flag = "rounded-sm border border-border px-1.5 py-px text-[10px] font-semibold tracking-[0.08em] uppercase";
  return (
    <span className="inline-flex gap-1">
      {doNotContact && <span className={`${flag} text-destructive`}>DNC</span>}
      {emailBounced && <span className={`${flag} text-destructive`}>Bounced</span>}
    </span>
  );
}
