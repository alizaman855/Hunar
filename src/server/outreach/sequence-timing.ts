import { addDays } from "@/lib/dates";

/**
 * Sequence step timing. Pure, no I/O: the sequence runner and the enroll action
 * both use it, and tests/sequence-timing.test.ts covers it.
 *
 * Rules:
 *  • Step 0 is due immediately when the enrollment is activated.
 *  • Step n (n > 0) is due `steps[n].delayDays` days after step n-1 was ACTUALLY sent,
 *    not after the enrollment started. A scheduler that was off for two weeks therefore
 *    resumes with the next single step instead of a burst of overdue ones.
 *  • A run advances an enrollment by at most ONE step. After a send, the next step's
 *    due time is computed from that send, so missed steps are never caught up in bulk.
 */

export type TimingStep = { order: number; delayDays: number };
export type TimingEnrollment = {
  status: "ACTIVE" | "PAUSED" | "COMPLETED" | "STOPPED_REPLIED" | "STOPPED_MANUAL";
  currentStep: number; // index (by `order`) of the next step to run
  nextRunAt: Date | null;
};

const sorted = (steps: TimingStep[]) => [...steps].sort((a, b) => a.order - b.order);

/** nextRunAt for a newly activated (or re-activated from scratch) enrollment. */
export function initialNextRunAt(now: Date): Date {
  return now;
}

/** The single step due for this enrollment at `now`, or null. Never more than one. */
export function dueStep<S extends TimingStep>(enrollment: TimingEnrollment, steps: S[], now: Date): S | null {
  if (enrollment.status !== "ACTIVE" || !enrollment.nextRunAt) return null;
  if (enrollment.nextRunAt.getTime() > now.getTime()) return null;
  return (sorted(steps)[enrollment.currentStep] as S | undefined) ?? null;
}

export type Advance =
  | { status: "ACTIVE"; currentStep: number; lastStepAt: Date; nextRunAt: Date }
  | { status: "COMPLETED"; currentStep: number; lastStepAt: Date; nextRunAt: null; completedAt: Date };

/**
 * State after the current step was sent at `sentAt` (the real send time, not the
 * time it was due). The next step's gap is counted from `sentAt`.
 */
export function advanceAfterSend(enrollment: TimingEnrollment, steps: TimingStep[], sentAt: Date): Advance {
  const ordered = sorted(steps);
  const nextIndex = enrollment.currentStep + 1;
  const next = ordered[nextIndex];
  if (!next) {
    return { status: "COMPLETED", currentStep: nextIndex, lastStepAt: sentAt, nextRunAt: null, completedAt: sentAt };
  }
  return { status: "ACTIVE", currentStep: nextIndex, lastStepAt: sentAt, nextRunAt: addDays(sentAt, Math.max(0, next.delayDays)) };
}

/** Converts legacy "days from enrollment start" offsets (0, 3, 7, 14) to gaps (0, 3, 4, 7). */
export function cumulativeToGaps(offsets: number[]): number[] {
  return offsets.map((d, i) => (i === 0 ? 0 : Math.max(0, d - offsets[i - 1]!)));
}
