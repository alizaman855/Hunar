import "server-only";
import type { LeadStatus, Prisma } from "@prisma/client";
import { addDays } from "@/lib/dates";
import { FIRST_FOLLOW_UP_DAYS, LEAD_STATUS_LABEL } from "@/features/leads/constants";

type Tx = Prisma.TransactionClient;
type LeadForStatus = {
  id: string;
  status: LeadStatus;
  firstContactAt: Date | null;
  nextFollowUpAt: Date | null;
};

/**
 * The single place a lead's status changes. Logs a STATUS_CHANGE activity and applies
 * side effects:
 *  • leaving NOT_CONTACTED (except to LOST) stamps first/last contact if missing
 *  • entering MESSAGED schedules the first follow-up (+3 days) if none is set
 *  • entering LOST clears the follow-up and records the reason
 * Returns false when the status is unchanged.
 */
export async function applyStatusChange(
  tx: Tx,
  lead: LeadForStatus,
  to: LeadStatus,
  opts: { userEmail: string | null; via: string; lostReason?: string | null; now?: Date },
): Promise<boolean> {
  if (lead.status === to) return false;
  const now = opts.now ?? new Date();

  const data: Prisma.LeadUncheckedUpdateInput = { status: to, statusChangedAt: now };
  if (lead.status === "NOT_CONTACTED" && to !== "LOST" && !lead.firstContactAt) {
    data.firstContactAt = now;
    data.lastContactAt = now;
  }
  if (to === "MESSAGED" && !lead.nextFollowUpAt) data.nextFollowUpAt = addDays(now, FIRST_FOLLOW_UP_DAYS);
  if (to === "LOST") {
    data.nextFollowUpAt = null;
    if (opts.lostReason !== undefined) data.lostReason = opts.lostReason?.trim() || null;
  }

  await tx.lead.update({ where: { id: lead.id }, data });
  await tx.activity.create({
    data: {
      leadId: lead.id,
      type: "STATUS_CHANGE",
      content: `${LEAD_STATUS_LABEL[lead.status]} → ${LEAD_STATUS_LABEL[to]}${
        to === "LOST" && opts.lostReason ? ` (${opts.lostReason})` : ""
      }`,
      metadata: { from: lead.status, to, via: opts.via },
      createdByEmail: opts.userEmail,
    },
  });
  return true;
}
