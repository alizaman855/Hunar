import type { EnrollmentStatus } from "@prisma/client";

export const ENROLLMENT_STATUS_LABEL: Record<EnrollmentStatus, string> = {
  ACTIVE: "Active",
  PAUSED: "Paused",
  COMPLETED: "Completed",
  STOPPED_REPLIED: "Replied",
  STOPPED_MANUAL: "Stopped",
};

export const ENROLLMENT_STATUS_CLASS: Record<EnrollmentStatus, string> = {
  ACTIVE: "bg-tone-olive-soft text-tone-olive",
  PAUSED: "bg-tone-ochre-soft text-tone-ochre",
  COMPLETED: "bg-muted text-muted-foreground",
  STOPPED_REPLIED: "bg-tone-ochre-soft text-tone-ochre",
  STOPPED_MANUAL: "bg-muted text-muted-foreground",
};

/** Day each step lands on when everything goes out on time (gaps are cumulative). */
export function stepDays(steps: { delayDays: number }[]): number[] {
  let day = 0;
  return steps.map((s, i) => (day = i === 0 ? 0 : day + s.delayDays));
}
