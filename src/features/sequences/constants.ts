import type { EnrollmentStatus } from "@prisma/client";

export const ENROLLMENT_STATUS_LABEL: Record<EnrollmentStatus, string> = {
  ACTIVE: "Active",
  PAUSED: "Paused",
  COMPLETED: "Completed",
  STOPPED_REPLIED: "Replied",
  STOPPED_MANUAL: "Stopped",
};

/** Dot color per enrollment status (ledger status tokens). Used with <StatusDot>. */
export const ENROLLMENT_STATUS_DOT: Record<EnrollmentStatus, string> = {
  ACTIVE: "bg-status-order",
  PAUSED: "bg-status-not-contacted",
  COMPLETED: "bg-status-sample-sent",
  STOPPED_REPLIED: "bg-status-replied",
  STOPPED_MANUAL: "bg-status-lost",
};

/** Day each step lands on when everything goes out on time (gaps are cumulative). */
export function stepDays(steps: { delayDays: number }[]): number[] {
  let day = 0;
  return steps.map((s, i) => (day = i === 0 ? 0 : day + s.delayDays));
}
