/** Timezone-safe date helpers (no dependencies). Shared by client and server. */

export const DAY_MS = 86_400_000;

export type CalendarDate = { y: number; m: number; d: number };

/** Offset (ms) of `tz` from UTC at the given instant. Positive east of UTC. */
export function tzOffsetMs(instant: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/** The instant of `hour`:00 local time on a calendar date in `tz` (DST-correct). */
export function zonedDateTime({ y, m, d }: CalendarDate, hour: number, tz: string): Date {
  const guess = Date.UTC(y, m - 1, d, hour);
  const first = guess - tzOffsetMs(guess, tz);
  // Re-check once in case a DST transition sits between guess and result.
  return new Date(guess - tzOffsetMs(first, tz));
}

/** The instant of 00:00 on a calendar date in `tz`. */
export function zonedMidnight(date: CalendarDate, tz: string): Date {
  return zonedDateTime(date, 0, tz);
}

/** Calendar date of an instant as seen in `tz`. */
export function calendarDateIn(instant: Date, tz: string): CalendarDate {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { y: get("year"), m: get("month"), d: get("day") };
}

/** 00:00 today in `tz` — the start of "sent today" counters. */
export function startOfTodayIn(tz: string, now: Date = new Date()): Date {
  return zonedMidnight(calendarDateIn(now, tz), tz);
}

/** 23:59:59.999 today in `tz` — the cut-off for "follow-up due". */
export function endOfTodayIn(tz: string, now: Date = new Date()): Date {
  const today = calendarDateIn(now, tz);
  return new Date(zonedMidnight(today, tz).getTime() + DAY_MS - 1);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

function valid({ y, m, d }: CalendarDate): boolean {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/**
 * Excel serial date → calendar date. Excel's epoch is 1899-12-30 (this also absorbs
 * the fake 1900-02-29). Reading the serial directly avoids the parser shifting dates
 * by the machine's timezone.
 */
export function excelSerialToDate(serial: number): CalendarDate | null {
  if (!Number.isFinite(serial) || serial < 1) return null;
  const ms = Date.UTC(1899, 11, 30) + Math.floor(serial) * DAY_MS;
  const dt = new Date(ms);
  const date = { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
  return valid(date) ? date : null;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * Parses spreadsheet/CSV date text. Ambiguous numeric dates are read day-first
 * (29/11/2026), the convention in Pakistan and the UK.
 */
export function parseDateText(input: string): CalendarDate | null {
  const s = input.trim().toLowerCase();
  if (!s) return null;

  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[t\s].*)?$/.exec(s);
  if (m) return check({ y: +m[1]!, m: +m[2]!, d: +m[3]! });

  m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})$/.exec(s);
  if (m) {
    const a = +m[1]!;
    const b = +m[2]!;
    const y = m[3]!.length === 2 ? 2000 + +m[3]! : +m[3]!;
    // Day-first unless that's impossible (e.g. 11/29/2026).
    return a > 12 || b <= 12 ? check({ y, m: b, d: a }) : check({ y, m: a, d: b });
  }

  m = /^(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})$/.exec(s); // 29 Nov 2026
  if (m) return monthName(+m[3]!, m[2]!, +m[1]!);

  m = /^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(s); // Nov 29, 2026
  if (m) return monthName(+m[3]!, m[1]!, +m[2]!);

  return null;

  function monthName(y: number, mon: string, d: number) {
    const idx = MONTHS.indexOf(mon);
    return idx === -1 ? null : check({ y, m: idx + 1, d });
  }
  function check(date: CalendarDate) {
    return valid(date) ? date : null;
  }
}

/** yyyy-mm-dd for <input type="date">, in `tz`. */
export function toDateInputValue(date: Date | string | null | undefined, tz: string): string {
  if (!date) return "";
  const { y, m, d } = calendarDateIn(new Date(date), tz);
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
