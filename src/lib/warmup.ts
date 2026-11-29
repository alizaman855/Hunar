/**
 * Daily email limit with warm-up. Pure (unit tested).
 * Warm-up starts at `warmupStartVolume` emails/day and adds `warmupWeeklyIncrement`
 * every full week since `warmupStartedAt`, never above `dailyEmailLimit`.
 */
export type LimitSettings = {
  dailyEmailLimit: number;
  warmupMode: boolean;
  warmupStartedAt: Date | null;
  warmupStartVolume: number;
  warmupWeeklyIncrement: number;
};

const WEEK_MS = 7 * 86_400_000;

export function effectiveDailyLimit(s: LimitSettings, now: Date = new Date()): number {
  if (!s.warmupMode) return s.dailyEmailLimit;
  const weeks = s.warmupStartedAt ? Math.max(0, Math.floor((now.getTime() - s.warmupStartedAt.getTime()) / WEEK_MS)) : 0;
  return Math.max(0, Math.min(s.dailyEmailLimit, s.warmupStartVolume + weeks * s.warmupWeeklyIncrement));
}
