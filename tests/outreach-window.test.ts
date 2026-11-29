import { describe, expect, it } from "vitest";
import { recipientTimezone } from "@/lib/timezones";
import {
  buildReferences,
  inSendingWindow,
  nextSendSlot,
  nextWindowStart,
  randomGapMs,
  replySubject,
} from "@/server/outreach/window";

describe("sending window (recipient's timezone)", () => {
  // 2026-12-01 08:30 UTC = 08:30 London, 19:30 Sydney, 02:30 Chicago
  const now = new Date("2026-12-01T08:30:00Z");

  it("checks the hour in the recipient's timezone", () => {
    expect(inSendingWindow(now, "Europe/London", 9, 17)).toBe(false);
    expect(inSendingWindow(new Date("2026-12-01T09:00:00Z"), "Europe/London", 9, 17)).toBe(true);
    expect(inSendingWindow(new Date("2026-12-01T16:59:00Z"), "Europe/London", 9, 17)).toBe(true);
    expect(inSendingWindow(new Date("2026-12-01T17:00:00Z"), "Europe/London", 9, 17)).toBe(false);
    expect(inSendingWindow(now, "Australia/Sydney", 9, 17)).toBe(false); // 19:30 there
  });

  it("finds the next window opening: later today, or tomorrow", () => {
    expect(nextWindowStart(now, "Europe/London", 9, 17).toISOString()).toBe("2026-12-01T09:00:00.000Z"); // later today
    // Sydney is UTC+11 in December: tomorrow 09:00 local = 2026-12-01T22:00Z
    expect(nextWindowStart(now, "Australia/Sydney", 9, 17).toISOString()).toBe("2026-12-01T22:00:00.000Z");
    // Chicago is UTC-6: 09:00 local today = 15:00Z
    expect(nextWindowStart(now, "America/Chicago", 9, 17).toISOString()).toBe("2026-12-01T15:00:00.000Z");
    const inside = new Date("2026-12-01T10:00:00Z");
    expect(nextWindowStart(inside, "Europe/London", 9, 17)).toEqual(inside);
  });

  it("handles DST changes (London, last Sunday of March)", () => {
    // 2026-03-28 18:00Z Saturday → next window Sunday 29 March 09:00 BST = 08:00Z
    expect(nextWindowStart(new Date("2026-03-28T18:00:00Z"), "Europe/London", 9, 17).toISOString()).toBe("2026-03-29T08:00:00.000Z");
  });
});

describe("pacing", () => {
  it("random gaps stay within 2–6 minutes", () => {
    expect(randomGapMs(2, 6, () => 0)).toBe(120_000);
    expect(randomGapMs(2, 6, () => 0.999999)).toBeLessThanOrEqual(360_000);
    expect(randomGapMs(2, 6, () => 0.5)).toBe(240_000);
    for (let i = 0; i < 200; i++) {
      const g = randomGapMs(2, 6);
      expect(g).toBeGreaterThanOrEqual(120_000);
      expect(g).toBeLessThanOrEqual(360_000);
    }
  });

  it("next slot is after the last send plus the gap, never in the past", () => {
    const now = new Date("2026-12-01T10:00:00Z");
    expect(nextSendSlot(now, null, 240_000)).toEqual(now);
    expect(nextSendSlot(now, new Date("2026-12-01T09:00:00Z"), 240_000)).toEqual(now); // long ago → now
    expect(nextSendSlot(now, new Date("2026-12-01T09:58:00Z"), 240_000).toISOString()).toBe("2026-12-01T10:02:00.000Z");
    expect(nextSendSlot(now, new Date("2026-12-01T10:05:00Z"), 240_000).toISOString()).toBe("2026-12-01T10:09:00.000Z"); // queued ahead
  });
});

describe("threading", () => {
  it("prefixes Re: once", () => {
    expect(replySubject("Leather jackets for Northside")).toBe("Re: Leather jackets for Northside");
    expect(replySubject("Re: Leather jackets")).toBe("Re: Leather jackets");
    expect(replySubject("RE: re: Fwd: Leather jackets")).toBe("Re: Leather jackets");
  });

  it("builds References from the previous chain plus the replied-to id", () => {
    expect(buildReferences(null, "<a@x>")).toBe("<a@x>");
    expect(buildReferences("<a@x>", "<b@x>")).toBe("<a@x> <b@x>");
    expect(buildReferences("<a@x> <b@x>", "<b@x>")).toBe("<a@x> <b@x>");
    expect(buildReferences(null, null)).toBeNull();
    const long = Array.from({ length: 30 }, (_, i) => `<m${i}@x>`).join(" ");
    const refs = buildReferences(long, "<new@x>")!.split(" ");
    expect(refs).toHaveLength(20);
    expect(refs[0]).toBe("<m0@x>"); // root kept
    expect(refs.at(-1)).toBe("<new@x>");
  });
});

describe("recipientTimezone", () => {
  it("prefers the lead's timezone, then its country", () => {
    expect(recipientTimezone({ timezone: "Europe/Paris", country: "GB" })).toBe("Europe/Paris");
    expect(recipientTimezone({ timezone: null, country: "GB" })).toBe("Europe/London");
    expect(recipientTimezone({ timezone: null, country: "AE" })).toBe("Asia/Dubai");
    expect(recipientTimezone({ timezone: null, country: "US" })).toBe("America/Chicago");
    expect(recipientTimezone({ timezone: "Not/AZone", country: "AU" })).toBe("Australia/Sydney");
    expect(recipientTimezone({ timezone: null, country: null })).toBe("UTC");
  });
});
