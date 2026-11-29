import { describe, expect, it } from "vitest";
import { effectiveDailyLimit } from "@/lib/warmup";
import { hashPassword, verifyPasswordHash } from "@/server/auth/password";

const WEEK = 7 * 86_400_000;
const base = { dailyEmailLimit: 30, warmupMode: false, warmupStartedAt: null, warmupStartVolume: 10, warmupWeeklyIncrement: 5 };

describe("warm-up daily limit", () => {
  it("is the daily limit when warm-up is off", () => {
    expect(effectiveDailyLimit(base)).toBe(30);
  });

  it("starts low, adds the increment each full week, and never exceeds the daily limit", () => {
    const start = new Date("2026-12-01T00:00:00Z");
    const on = { ...base, warmupMode: true, warmupStartedAt: start };
    expect(effectiveDailyLimit(on, new Date(start.getTime() + 6 * 86_400_000))).toBe(10);
    expect(effectiveDailyLimit(on, new Date(start.getTime() + WEEK))).toBe(15);
    expect(effectiveDailyLimit(on, new Date(start.getTime() + 3 * WEEK))).toBe(25);
    expect(effectiveDailyLimit(on, new Date(start.getTime() + 10 * WEEK))).toBe(30);
    expect(effectiveDailyLimit({ ...on, warmupStartedAt: null })).toBe(10);
  });
});

describe("password hashing", () => {
  it("verifies the right password only; each hash is salted", async () => {
    const a = await hashPassword("correct horse battery");
    const b = await hashPassword("correct horse battery");
    expect(a).toMatch(/^scrypt\$/);
    expect(a).not.toBe(b);
    expect(await verifyPasswordHash("correct horse battery", a)).toBe(true);
    expect(await verifyPasswordHash("correct horse batter", a)).toBe(false);
    expect(await verifyPasswordHash("x", "garbage")).toBe(false);
  });
});
