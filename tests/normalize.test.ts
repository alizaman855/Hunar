import { describe, expect, it } from "vitest";
import { countryFlag, resolveCountry } from "@/lib/countries";
import { addDays, endOfTodayIn, excelSerialToDate, parseDateText, zonedMidnight } from "@/lib/dates";
import {
  matchEnumLabel,
  normalizeEmail,
  normalizeInstagram,
  normalizePhone,
  normalizeWebsite,
  parseNumber,
  parseTags,
  websiteDomain,
  whatsappLink,
} from "@/features/leads/normalize";
import { LEAD_TYPES } from "@/features/leads/constants";

describe("resolveCountry", () => {
  it.each([
    ["UK", "GB"],
    ["U.K.", "GB"],
    ["England", "GB"],
    ["United Kingdom", "GB"],
    ["USA", "US"],
    ["U.S.A.", "US"],
    ["United States", "US"],
    ["UAE", "AE"],
    ["United Arab Emirates", "AE"],
    ["Dubai", "AE"],
    ["Australia", "AU"],
    ["germany", "DE"],
    ["The Netherlands", "NL"],
    ["Holland", "NL"],
    ["KSA", "SA"],
    ["Saudi Arabia", "SA"],
    ["Türkiye", "TR"],
    ["gb", "GB"],
    ["  ireland ", "IE"],
  ])("%s → %s", (input, code) => {
    expect(resolveCountry(input)).toBe(code);
  });

  it("returns null for unknown input", () => {
    expect(resolveCountry("Narnia")).toBeNull();
    expect(resolveCountry("")).toBeNull();
    expect(resolveCountry("ZZ")).toBeNull();
  });

  it("builds flags", () => {
    expect(countryFlag("GB")).toBe("🇬🇧");
  });
});

describe("identifiers", () => {
  it("normalizes Instagram handles and URLs", () => {
    expect(normalizeInstagram("@IronFistBoxing")).toBe("ironfistboxing");
    expect(normalizeInstagram("https://www.instagram.com/iron.fist_boxing/?hl=en")).toBe("iron.fist_boxing");
    expect(normalizeInstagram("instagram.com/ironfist/")).toBe("ironfist");
    expect(normalizeInstagram("not a handle!")).toBeNull();
    expect(normalizeInstagram("https://instagram.com/p/abc123")).toBeNull();
  });

  it("extracts website domains", () => {
    expect(websiteDomain("ironfist.co.uk")).toBe("ironfist.co.uk");
    expect(websiteDomain("https://WWW.IronFist.co.uk/shop?x=1")).toBe("ironfist.co.uk");
    expect(websiteDomain("http://shop.example.com:8080")).toBe("shop.example.com");
    expect(websiteDomain("instagram.com/foo")).toBeNull();
    expect(websiteDomain("n/a")).toBeNull();
    expect(normalizeWebsite("ironfist.co.uk")).toBe("https://ironfist.co.uk");
  });

  it("normalizes emails", () => {
    expect(normalizeEmail(" James@IronFist.co.uk ")).toBe("james@ironfist.co.uk");
    expect(normalizeEmail("mailto:a@b.com")).toBe("a@b.com");
    expect(normalizeEmail("james at ironfist")).toBeNull();
  });

  it("normalizes phones with a country hint and builds wa.me links", () => {
    expect(normalizePhone("07911 123456", "GB")).toEqual({ value: "+447911123456", valid: true });
    expect(normalizePhone("0044 7911 123456", null).value).toBe("+447911123456");
    expect(normalizePhone("+971 50 123 4567", null)).toEqual({ value: "+971501234567", valid: true });
    expect(normalizePhone("12", null).valid).toBe(false);
    expect(whatsappLink("+971501234567", "Hi Ahmed")).toBe("https://wa.me/971501234567?text=Hi%20Ahmed");
    expect(whatsappLink(null, "x")).toBeNull();
  });
});

describe("values", () => {
  it("parses numbers", () => {
    expect(parseNumber("$18.50")).toBe(18.5);
    expect(parseNumber("12,000")).toBe(12000);
    expect(parseNumber("12k")).toBe(12000);
    expect(parseNumber("1.2M")).toBe(1_200_000);
    expect(parseNumber("100 pcs")).toBe(100);
    expect(parseNumber(85)).toBe(85);
    expect(parseNumber("lots")).toBeNull();
  });

  it("parses tags", () => {
    expect(parseTags("UK, gloves; #VIP, uk")).toEqual(["uk", "gloves", "vip"]);
  });

  it("matches enum labels", () => {
    expect(matchEnumLabel("Amazon seller", LEAD_TYPES)).toBe("AMAZON_SELLER");
    expect(matchEnumLabel("fitness-studio", LEAD_TYPES)).toBe("FITNESS_STUDIO");
    expect(matchEnumLabel("Spaceship", LEAD_TYPES)).toBeNull();
  });
});

describe("dates", () => {
  it("converts Excel serials without timezone drift", () => {
    // 46355 = 2026-11-29 (the tracker's example rows)
    expect(excelSerialToDate(46355)).toEqual({ y: 2026, m: 11, d: 29 });
    expect(excelSerialToDate(46355.75)).toEqual({ y: 2026, m: 11, d: 29 });
  });

  it("parses date text day-first", () => {
    expect(parseDateText("2026-11-29")).toEqual({ y: 2026, m: 11, d: 29 });
    expect(parseDateText("29/11/2026")).toEqual({ y: 2026, m: 11, d: 29 });
    expect(parseDateText("05/03/2026")).toEqual({ y: 2026, m: 3, d: 5 });
    expect(parseDateText("11/29/2026")).toEqual({ y: 2026, m: 11, d: 29 });
    expect(parseDateText("29 Nov 2026")).toEqual({ y: 2026, m: 11, d: 29 });
    expect(parseDateText("Nov 29, 2026")).toEqual({ y: 2026, m: 11, d: 29 });
    expect(parseDateText("31/02/2026")).toBeNull();
    expect(parseDateText("soon")).toBeNull();
  });

  it("computes midnight in a timezone", () => {
    expect(zonedMidnight({ y: 2026, m: 11, d: 29 }, "Asia/Karachi").toISOString()).toBe("2026-11-28T19:00:00.000Z");
    expect(zonedMidnight({ y: 2026, m: 7, d: 1 }, "Europe/London").toISOString()).toBe("2026-06-30T23:00:00.000Z");
    expect(addDays(new Date("2026-11-28T19:00:00Z"), 3).toISOString()).toBe("2026-12-01T19:00:00.000Z");
  });

  it("computes end of today in a timezone", () => {
    const now = new Date("2026-11-29T20:30:00Z"); // already 30 Nov 01:30 in Karachi
    expect(endOfTodayIn("Asia/Karachi", now).toISOString()).toBe("2026-11-30T18:59:59.999Z");
  });
});
