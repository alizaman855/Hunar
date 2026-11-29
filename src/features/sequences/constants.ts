import type { EnrollmentStatus } from "@prisma/client";

export const ENROLLMENT_STATUS_LABEL: Record<EnrollmentStatus, string> = {
  ACTIVE: "Active",
  PAUSED: "Paused",
  COMPLETED: "Completed",
  STOPPED_REPLIED: "Replied",
  STOPPED_MANUAL: "Stopped",
};

export const ENROLLMENT_STATUS_CLASS: Record<EnrollmentStatus, string> = {
  ACTIVE: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  PAUSED: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  COMPLETED: "bg-muted text-muted-foreground",
  STOPPED_REPLIED: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  STOPPED_MANUAL: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
};

/** Day each step lands on when everything goes out on time (gaps are cumulative). */
export function stepDays(steps: { delayDays: number }[]): number[] {
  let day = 0;
  return steps.map((s, i) => (day = i === 0 ? 0 : day + s.delayDays));
}
