import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import {
  autoMap,
  detectHeaderRow,
  isEmptyRow,
  isExampleLead,
  isLeadHeader,
  matchWorkspaceByName,
  normalizeRow,
  type RawCell,
} from "@/features/leads/import/mapping";
import { parseSpreadsheet } from "@/features/leads/import/parse";
import { mergeLeadData, type MergeTarget } from "@/features/leads/merge";

const TZ = "Asia/Karachi";
const HEADERS = [
  "#",
  "Brand / Business",
  "Type",
  "Country",
  "Contact Person",
  "Instagram",
  "Email",
  "Website",
  "Followers",
  "Product Interest",
  "Source",
  "First Contact Date",
  "Channel",
  "Follow-up 1 (+3d)",
  "Follow-up 2 (+7d)",
  "Follow-up 3 (+14d)",
  "Status",
  "Quantity (pcs)",
  "Quoted Price (USD/pc)",
  "Order Value (USD)",
  "Notes",
];
const SERIAL_29_NOV_2026 = 46355;

/** Builds a workbook shaped like Hunar_Business_Tracker.xlsx. */
function trackerWorkbook(): ArrayBuffer {
  const wb = XLSX.utils.book_new();

  const dash = XLSX.utils.aoa_to_sheet([
    ["HUNAR — Sales Dashboard"],
    ["Calculated automatically"],
    [],
    ["Page", "Total Leads", "Messaged+", "Replied+", "Quoted", "Samples Sent", "Orders", "Lost", "Reply Rate", "Order Value (USD)"],
    ["@thehunar.pk", 1, 1, 1, 0, 0, 0, 0, 1, 0],
  ]);
  XLSX.utils.book_append_sheet(wb, dash, "Dashboard");

  const tab = (name: string, rows: RawCell[][]) => {
    const pre: RawCell[][] = [[`@${name} — Leads & Outreach`], ["Row 5 is an example"], [], HEADERS, ...rows];
    // 200 pre-formatted rows: only "#" and empty formula results.
    for (let i = rows.length + 1; i <= 200; i++) {
      pre.push([i, null, null, null, null, null, null, null, null, null, null, null, null, "", "", "", null, null, null, "", null]);
    }
    const sheet = XLSX.utils.aoa_to_sheet(pre);
    XLSX.utils.book_append_sheet(wb, sheet, name);
  };

  tab("thehunar.pk", [
    [1, "Iron Fist Boxing", "Gym", "UK", "James", "@ironfistboxing", "james@ironfist.co.uk", "ironfist.co.uk", 12000, "Boxing gloves", "Instagram", SERIAL_29_NOV_2026, "DM", SERIAL_29_NOV_2026 + 3, SERIAL_29_NOV_2026 + 7, SERIAL_29_NOV_2026 + 14, "Replied", 100, 18, 1800, "Wants red/black design"],
    [2, "Real Gym Ltd", "Fitness studio", "U.S.A.", "Sam", "https://instagram.com/RealGym/", "SAM@realgym.com", "https://www.realgym.com/", "8.5k", "MMA gloves", "Trade fair", "28/11/2026", "Email", "", "", "", "Messaged", "50", "$22.50", "", "Met at expo"],
    [3, null, "Gym", "UK", null, null, "bad-email", null, null, null, null, null, null, "", "", "", "Not contacted", null, null, "", "no name"],
  ]);
  tab("thehunarleather", [
    [1, "Northside Moto Co.", "Shop", "USA", "Mike", "@northsidemoto", "mike@northsidemoto.com", "northsidemoto.com", 8500, "Leather jacket", "Google", SERIAL_29_NOV_2026, "Email", "", "", "", "Messaged", 50, 85, 4250, "Biker jackets"],
  ]);

  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

const workspaces = [
  { id: "w1", handle: "thehunar.pk", slug: "thehunar-pk" },
  { id: "w2", handle: "thehunarleather", slug: "thehunarleather" },
  { id: "w3", handle: "hunarinstruments", slug: "hunarinstruments" },
];

describe("tracker workbook import", () => {
  const sheets = parseSpreadsheet(trackerWorkbook(), "Hunar_Business_Tracker.xlsx");

  it("detects header row 4 on lead tabs and rejects the dashboard tab", () => {
    const [dash, pk] = sheets;
    expect(detectHeaderRow(pk!.rows)).toBe(3); // 0-based → Excel row 4
    expect(isLeadHeader(pk!.rows[3]!)).toBe(true);
    const dashHeader = detectHeaderRow(dash!.rows);
    expect(dashHeader === null || !isLeadHeader(dash!.rows[dashHeader]!)).toBe(true);
  });

  it("maps tabs to workspaces by name", () => {
    expect(matchWorkspaceByName("thehunar.pk", workspaces)?.id).toBe("w1");
    expect(matchWorkspaceByName("@thehunarleather", workspaces)?.id).toBe("w2");
    expect(matchWorkspaceByName("Dashboard", workspaces)).toBeNull();
  });

  it("ignores calculated columns in the mapping", () => {
    const mapping = autoMap(HEADERS);
    expect(mapping[0]).toBeNull(); // #
    expect(mapping[13]).toBeNull(); // Follow-up 1
    expect(mapping[19]).toBeNull(); // Order Value
    expect(mapping[1]).toBe("businessName");
    expect(mapping[12]).toBe("primaryChannel");
    expect(mapping[17]).toBe("estimatedQty");
    expect(mapping[18]).toBe("quotedPriceUsd");
    expect(mapping[11]).toBe("firstContactAt");
  });

  it("skips the 200 pre-formatted empty rows", () => {
    const pk = sheets[1]!;
    const data = pk.rows.slice(4);
    const nonEmpty = data.filter((r) => !isEmptyRow(r, pk.rows[3]!));
    expect(data.length).toBe(200);
    expect(nonEmpty).toHaveLength(3);
  });

  it("normalizes the example row exactly", () => {
    const pk = sheets[1]!;
    const mapping = autoMap(pk.rows[3]!);
    const { data, warnings, errors } = normalizeRow(pk.rows[4]!, mapping, TZ);
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
    expect(data).toMatchObject({
      businessName: "Iron Fist Boxing",
      type: "GYM",
      country: "GB",
      contactPerson: "James",
      instagram: "ironfistboxing",
      email: "james@ironfist.co.uk",
      website: "https://ironfist.co.uk",
      websiteDomain: "ironfist.co.uk",
      followers: 12000,
      productInterest: "Boxing gloves",
      source: "INSTAGRAM",
      primaryChannel: "INSTAGRAM_DM",
      status: "REPLIED",
      estimatedQty: 100,
      quotedPriceUsd: 18,
      firstContactAt: "2026-11-28T19:00:00.000Z", // 29 Nov 00:00 Karachi
      nextFollowUpAt: null, // only MESSAGED gets the +3d follow-up
    });
    expect(isExampleLead(data.businessName)).toBe(true);
  });

  it("normalizes messy text values and sets the MESSAGED follow-up", () => {
    const pk = sheets[1]!;
    const { data, errors } = normalizeRow(pk.rows[5]!, autoMap(pk.rows[3]!), TZ);
    expect(errors).toEqual([]);
    expect(data).toMatchObject({
      type: "FITNESS_STUDIO",
      country: "US",
      instagram: "realgym",
      email: "sam@realgym.com",
      websiteDomain: "realgym.com",
      followers: 8500,
      source: "TRADE_FAIR",
      primaryChannel: "EMAIL",
      status: "MESSAGED",
      estimatedQty: 50,
      quotedPriceUsd: 22.5,
      firstContactAt: "2026-11-27T19:00:00.000Z",
      nextFollowUpAt: "2026-11-30T19:00:00.000Z",
    });
    expect(isExampleLead(data.businessName)).toBe(false);
  });

  it("flags rows without a business name as invalid and drops bad emails with a warning", () => {
    const pk = sheets[1]!;
    const { errors, warnings, data } = normalizeRow(pk.rows[6]!, autoMap(pk.rows[3]!), TZ);
    expect(errors).toContain("Missing business name");
    expect(warnings.some((w) => w.includes("bad-email"))).toBe(true);
    expect(data.email).toBeNull();
  });

  it("maps every channel label", () => {
    const mapping = autoMap(["Brand / Business", "Channel"]);
    const ch = (label: string) => normalizeRow(["X", label], mapping, TZ).data.primaryChannel;
    expect(ch("DM")).toBe("INSTAGRAM_DM");
    expect(ch("Email")).toBe("EMAIL");
    expect(ch("WhatsApp")).toBe("WHATSAPP");
    expect(ch("Call")).toBe("PHONE");
    expect(ch("LinkedIn")).toBe("OTHER");
  });

  it("maps status, type and source labels", () => {
    const mapping = autoMap(["Brand / Business", "Status", "Type", "Source"]);
    const row = (s: string, t: string, src: string) => normalizeRow(["X", s, t, src], mapping, TZ).data;
    expect(row("Sample sent", "Amazon seller", "ImportYeti")).toMatchObject({
      status: "SAMPLE_SENT",
      type: "AMAZON_SELLER",
      source: "IMPORTYETI",
    });
    expect(row("Not contacted", "Barber shop", "Trade fair")).toMatchObject({
      status: "NOT_CONTACTED",
      type: "BARBER_SHOP",
      source: "TRADE_FAIR",
    });
    expect(row("Lost", "Dental supplier", "LinkedIn")).toMatchObject({
      status: "LOST",
      type: "DENTAL_SUPPLIER",
      source: "LINKEDIN",
    });
    expect(row("Order", "Salon", "Referral").status).toBe("ORDER");
  });
});

describe("CSV import", () => {
  it("parses CSV without reinterpreting day-first dates", () => {
    const csv = "Brand / Business,First Contact Date,Status\nAcme,05/03/2026,Messaged\n";
    const [sheet] = parseSpreadsheet(new TextEncoder().encode(csv).buffer as ArrayBuffer, "leads.csv");
    const header = detectHeaderRow(sheet!.rows);
    expect(header).toBe(0);
    const { data } = normalizeRow(sheet!.rows[1]!, autoMap(sheet!.rows[0]!), TZ);
    expect(data.firstContactAt).toBe("2026-03-04T19:00:00.000Z"); // 5 March, not 3 May
  });
});

describe("mergeLeadData", () => {
  const existing: MergeTarget = {
    type: "OTHER",
    source: "INSTAGRAM",
    status: "NOT_CONTACTED",
    country: null,
    contactPerson: "James",
    instagram: "ironfist",
    email: null,
    website: null,
    websiteDomain: null,
    phone: null,
    followers: 100,
    productInterest: null,
    primaryChannel: null,
    estimatedQty: null,
    quotedPriceUsd: null,
    lostReason: null,
    notes: "Old note",
    tags: ["uk"],
    firstContactAt: new Date("2026-11-20T00:00:00Z"),
    lastContactAt: null,
    nextFollowUpAt: null,
  };

  it("fills only empty fields and never overwrites", () => {
    const sheets = parseSpreadsheet(trackerWorkbook(), "t.xlsx");
    const pk = sheets[1]!;
    const { data } = normalizeRow(pk.rows[4]!, autoMap(pk.rows[3]!), TZ);
    const patch = mergeLeadData(existing, { ...data, tags: ["uk", "gloves"] });

    expect(patch.contactPerson).toBeUndefined(); // kept "James"
    expect(patch.followers).toBeUndefined(); // kept 100
    expect(patch.instagram).toBeUndefined();
    expect(patch.email).toBe("james@ironfist.co.uk");
    expect(patch.country).toBe("GB");
    expect(patch.type).toBe("GYM"); // replaces OTHER
    expect(patch.source).toBeUndefined(); // INSTAGRAM kept
    expect(patch.status).toBe("REPLIED"); // forward from NOT_CONTACTED
    expect(patch.tags).toEqual(["uk", "gloves"]);
    expect(patch.notes).toBe("Old note\n\nWants red/black design");
    expect(patch.firstContactAt).toBeUndefined(); // existing is earlier
  });

  it("does not move status backwards or sideways", () => {
    const patch = mergeLeadData({ ...existing, status: "QUOTED" }, {
      ...normalizeRow(["X", "Messaged"], autoMap(["Brand / Business", "Status"]), TZ).data,
    });
    expect(patch.status).toBeUndefined();
  });
});
