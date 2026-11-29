import { calendarDateIn, DAY_MS, zonedMidnight } from "@/lib/dates";

/** Display formatters. Dates render in the business timezone, passed from the server. */

export function formatDate(date: Date | string | null | undefined, tz: string): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "numeric", month: "short", year: "numeric" }).format(
    new Date(date),
  );
}

export function formatDateTime(date: Date | string | null | undefined, tz: string): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

/** Whole calendar days from today (in tz) to `date`: 0 = today, -2 = two days ago. */
export function daysFromToday(date: Date | string, tz: string, now: Date = new Date()): number {
  const today = zonedMidnight(calendarDateIn(now, tz), tz).getTime();
  const target = zonedMidnight(calendarDateIn(new Date(date), tz), tz).getTime();
  return Math.round((target - today) / DAY_MS);
}

export function relativeDue(date: Date | string | null | undefined, tz: string): { label: string; overdue: boolean; today: boolean } | null {
  if (!date) return null;
  const d = daysFromToday(date, tz);
  if (d === 0) return { label: "Today", overdue: false, today: true };
  if (d < 0) return { label: `${-d}d overdue`, overdue: true, today: false };
  if (d === 1) return { label: "Tomorrow", overdue: false, today: false };
  return { label: `In ${d}d`, overdue: false, today: false };
}

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
export const formatCompact = (n: number | null | undefined) => (n === null || n === undefined ? "—" : compact.format(n));

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
export const formatUsd = (n: number | null | undefined) => (n === null || n === undefined ? "—" : usd.format(n));
