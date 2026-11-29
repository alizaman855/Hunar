import { describe, expect, it } from "vitest";
import { calendarDays, captionWithHashtags, detectContentHeader, parseContentRow, parseHashtags, shiftAnchor, weekStart } from "@/features/content/model";
import { cleanCaption } from "@/features/content/prompts";

describe("content model", () => {
  it("normalizes hashtags: lowercase, #-prefixed, unique", () => {
    expect(parseHashtags("#Boxing, gloves  #MMA #boxing ##fight-gear")).toEqual(["#boxing", "#gloves", "#mma", "#fightgear"]);
    expect(parseHashtags("")).toEqual([]);
  });

  it("copies caption and hashtags with a blank line between", () => {
    expect(captionWithHashtags("New gloves drop", ["#boxing", "#mma"])).toBe("New gloves drop\n\n#boxing #mma");
    expect(captionWithHashtags("", ["#boxing"])).toBe("#boxing");
  });

  it("detects the Content Plan header and parses rows", () => {
    const rows = [
      ["Content Plan"],
      [],
      ["Date", "Page", "Post Type", "Product", "Caption", "Hashtags", "Status", "Likes", "Comments", "DMs Received"],
      [46356, "thehunar.pk", "Reel", "16oz gloves", "Fight night ready", "#boxing #gloves", "Posted", 120, "8", 3],
      ["05/12/2026", null, "Carousel ", "Jackets", null, null, "Planned", null, null, null],
      [null, null, null, null, null, null, null, null, null, null],
      ["someday", "thehunar.pk", "Livestream", null, "Hello", null, "Maybe", null, null, null],
    ];
    const h = detectContentHeader(rows)!;
    expect(h.index).toBe(2);
    const parsed = rows.slice(3).map((r, i) => parseContentRow(r, h.columns, i + 4));
    expect(parsed[0]).toMatchObject({ date: { y: 2026, m: 11, d: 30 }, page: "thehunar.pk", type: "REEL", status: "POSTED", likes: 120, comments: 8, dms: 3, hashtags: ["#boxing", "#gloves"], warnings: [] });
    expect(parsed[1]).toMatchObject({ date: { y: 2026, m: 12, d: 5 }, page: null, type: "CAROUSEL", status: "IDEA", likes: 0 });
    expect(parsed[2]).toBeNull();
    expect(parsed[3]!.type).toBe("IMAGE");
    expect(parsed[3]!.status).toBe("IDEA");
    expect(parsed[3]!.warnings).toHaveLength(3);
  });

  it("calendar grids start on Monday", () => {
    expect(weekStart("2026-12-03")).toBe("2026-11-30"); // Thursday → Monday
    const month = calendarDays("month", "2026-12-15");
    expect(month).toHaveLength(42);
    expect(month[0]).toBe("2026-11-30");
    expect(month).toContain("2026-12-31");
    expect(calendarDays("week", "2026-12-06")).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(shiftAnchor("month", "2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftAnchor("week", "2026-12-31", -1)).toBe("2026-12-24");
  });

  it("splits an AI caption into caption and hashtags", () => {
    expect(cleanCaption('Caption: "Built for fight night 🥊 DM us for wholesale."\n\n#boxing #Gloves #mma')).toEqual({
      caption: "Built for fight night 🥊 DM us for wholesale.",
      hashtags: "#boxing #gloves #mma",
    });
    expect(cleanCaption("Just a caption.")).toEqual({ caption: "Just a caption.", hashtags: "" });
  });
});
