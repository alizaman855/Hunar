import { describe, expect, it } from "vitest";
import { DAY_MS } from "@/lib/dates";
import {
  advanceAfterSend,
  cumulativeToGaps,
  dueStep,
  initialNextRunAt,
  type TimingEnrollment,
} from "@/server/outreach/sequence-timing";

// Default sequence: Day 0 → Day 3 → Day 7 → Day 14, stored as gaps after each previous send.
const STEPS = [
  { order: 0, delayDays: 0, name: "first" },
  { order: 1, delayDays: 3, name: "follow1" },
  { order: 2, delayDays: 4, name: "follow2" },
  { order: 3, delayDays: 7, name: "final" },
];
const T0 = new Date("2026-12-01T09:00:00Z");
const at = (days: number, hours = 0) => new Date(T0.getTime() + days * DAY_MS + hours * 3_600_000);

/**
 * Simulates a scheduler ticking every 15 minutes from `from` to `to`, sending at
 * most one step per enrollment per tick (what the phase 4 runner will do).
 */
function simulate(enrollment: TimingEnrollment, from: Date, to: Date) {
  const sends: { step: string; at: Date }[] = [];
  let e = { ...enrollment };
  for (let t = from.getTime(); t <= to.getTime(); t += 15 * 60_000) {
    const now = new Date(t);
    const step = dueStep(e, STEPS, now);
    if (!step) continue;
    sends.push({ step: step.name, at: now });
    const next = advanceAfterSend(e, STEPS, now);
    e = { status: next.status, currentStep: next.currentStep, nextRunAt: next.nextRunAt };
  }
  return { sends, final: e };
}

describe("sequence timing", () => {
  it("step 0 is due immediately on activation", () => {
    const e: TimingEnrollment = { status: "ACTIVE", currentStep: 0, nextRunAt: initialNextRunAt(T0) };
    expect(dueStep(e, STEPS, T0)?.name).toBe("first");
  });

  it("enrollment created 20 days ago with no sends: only step 0 is due, then real gaps", () => {
    // Enrolled 20 days before the scheduler first runs (e.g. enrolled in phase 2).
    const enrolledAt = at(-20);
    const e: TimingEnrollment = { status: "ACTIVE", currentStep: 0, nextRunAt: initialNextRunAt(enrolledAt) };

    // On the first run, exactly one step is due even though 20 days have passed.
    expect(dueStep(e, STEPS, T0)?.name).toBe("first");

    const { sends, final } = simulate(e, T0, at(30));
    expect(sends.map((s) => s.step)).toEqual(["first", "follow1", "follow2", "final"]);

    // Gaps between actual sends are 3, 4 and 7 days, not a same-day burst.
    const gaps = sends.slice(1).map((s, i) => (s.at.getTime() - sends[i]!.at.getTime()) / DAY_MS);
    expect(gaps).toEqual([3, 4, 7]);
    expect(sends[0]!.at).toEqual(T0);
    expect(final.status).toBe("COMPLETED");
  });

  it("never sends more than one step per enrollment per run", () => {
    const e: TimingEnrollment = { status: "ACTIVE", currentStep: 0, nextRunAt: at(-60) };
    const first = dueStep(e, STEPS, T0)!;
    const after = advanceAfterSend(e, STEPS, T0);
    // Same instant, same run: the next step isn't due yet.
    expect(first.name).toBe("first");
    expect(dueStep({ ...e, ...after }, STEPS, T0)).toBeNull();
    expect(after.nextRunAt).toEqual(at(3));
  });

  it("counts the gap from the ACTUAL send, not from when the step was due", () => {
    // Step 1 was due on day 3 but sending was delayed (window/limits) until day 5.
    const e: TimingEnrollment = { status: "ACTIVE", currentStep: 1, nextRunAt: at(3) };
    const after = advanceAfterSend(e, STEPS, at(5, 2));
    expect(after.nextRunAt).toEqual(at(9, 2)); // +4 days from the real send
  });

  it("ignores paused, stopped and completed enrollments", () => {
    for (const status of ["PAUSED", "COMPLETED", "STOPPED_REPLIED", "STOPPED_MANUAL"] as const) {
      expect(dueStep({ status, currentStep: 0, nextRunAt: at(-1) }, STEPS, T0)).toBeNull();
    }
  });

  it("converts legacy cumulative offsets to gaps", () => {
    expect(cumulativeToGaps([0, 3, 7, 14])).toEqual([0, 3, 4, 7]);
    expect(cumulativeToGaps([2, 5])).toEqual([0, 3]);
  });
});
