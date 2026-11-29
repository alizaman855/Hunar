import { calendarDateIn, DAY_MS, zonedDateTime, zonedMidnight } from "@/lib/dates";

/**
 * Sending window and pacing. Pure (no I/O), covered by tests/outreach-window.test.ts.
 */

function hourIn(instant: Date, tz: string): number {
  const h = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(instant);
  return Number(h);
}

/** True when `now` falls inside [startHour, endHour) in the recipient's timezone. */
export function inSendingWindow(now: Date, tz: string, startHour: number, endHour: number): boolean {
  const h = hourIn(now, tz);
  return h >= startHour && h < endHour;
}

/**
 * The next moment the window opens: today at `startHour` if that's still ahead,
 * otherwise tomorrow at `startHour` (all in the recipient's timezone).
 * If `now` is already inside the window, returns `now`.
 */
export function nextWindowStart(now: Date, tz: string, startHour: number, endHour: number): Date {
  if (inSendingWindow(now, tz, startHour, endHour)) return now;
  const todayDate = calendarDateIn(now, tz);
  const startToday = zonedDateTime(todayDate, startHour, tz);
  if (startToday > now) return startToday;
  // Tomorrow's calendar date (via noon to stay clear of DST edges), at startHour local.
  const tomorrowDate = calendarDateIn(new Date(zonedMidnight(todayDate, tz).getTime() + DAY_MS + 12 * 3_600_000), tz);
  return zonedDateTime(tomorrowDate, startHour, tz);
}

/** Random gap in [minMinutes, maxMinutes] minutes, as ms. `random` is injectable for tests. */
export function randomGapMs(minMinutes: number, maxMinutes: number, random: () => number = Math.random): number {
  const lo = Math.max(0, Math.min(minMinutes, maxMinutes));
  const hi = Math.max(minMinutes, maxMinutes);
  return Math.round((lo + random() * (hi - lo)) * 60_000);
}

/**
 * When the next sequence email may go out: at least a random 2–6 min after the
 * previous scheduled/sent outreach email, and never in the past.
 */
export function nextSendSlot(now: Date, lastSendAt: Date | null, gapMs: number): Date {
  if (!lastSendAt) return now;
  const earliest = lastSendAt.getTime() + gapMs;
  return new Date(Math.max(now.getTime(), earliest));
}

/** "Re: <subject>" without stacking ("Re: Re: …"). */
export function replySubject(subject: string): string {
  const base = subject.replace(/^\s*((re|fw|fwd)\s*:\s*)+/i, "").trim();
  return `Re: ${base}`;
}

/** References header: previous references + the message being replied to, de-duplicated, capped. */
export function buildReferences(previous: string | null, inReplyTo: string | null): string | null {
  const ids = `${previous ?? ""} ${inReplyTo ?? ""}`.match(/<[^<>\s]+>/g) ?? [];
  const unique = [...new Set(ids)];
  // Keep the root + the most recent ids (RFC 5322 suggests trimming long chains).
  const trimmed = unique.length > 20 ? [unique[0]!, ...unique.slice(-19)] : unique;
  return trimmed.length ? trimmed.join(" ") : null;
}

