/**
 * Pure import logic: header detection, column auto-mapping and per-row normalization.
 * No I/O here, so all of it is unit-tested (tests/import-*.test.ts).
 */
import type { Channel, LeadSource, LeadStatus, LeadType } from "@prisma/client";
import { addDays, excelSerialToDate, parseDateText, zonedMidnight } from "@/lib/dates";
import { resolveCountry } from "@/lib/countries";
import { CHANNELS, FIRST_FOLLOW_UP_DAYS, LEAD_SOURCES, LEAD_STATUSES, LEAD_TYPES } from "@/features/leads/constants";
import {
  matchEnumLabel,
  normalizeEmail,
  normalizeInstagram,
  normalizePhone,
  normalizeWebsite,
  parseNumber,
  parseTags,
  websiteDomain,
} from "@/features/leads/normalize";

export type RawCell = string | number | null;

export const IMPORT_FIELDS = {
  businessName: "Business name",
  type: "Type",
  country: "Country",
  contactPerson: "Contact person",
  instagram: "Instagram",
  email: "Email",
  website: "Website",
  phone: "Phone / WhatsApp",
  followers: "Followers",
  productInterest: "Product interest",
  source: "Source",
  firstContactAt: "First contact date",
  primaryChannel: "Channel",
  status: "Status",
  estimatedQty: "Quantity (pcs)",
  quotedPriceUsd: "Quoted price (USD/pc)",
  notes: "Notes",
  tags: "Tags",
  lostReason: "Lost reason",
} as const;

export type ImportField = keyof typeof IMPORT_FIELDS;
export type ColumnMapping = (ImportField | null)[]; // index = column; null = ignore

export const normalizeHeader = (h: RawCell) =>
  String(h ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const SYNONYMS: Record<ImportField, string[]> = {
  businessName: ["brandbusiness", "brand", "business", "businessname", "company", "companyname", "brandname", "name"],
  type: ["type", "businesstype", "leadtype", "category"],
  country: ["country", "location"],
  contactPerson: ["contactperson", "contact", "contactname", "person", "owner"],
  instagram: ["instagram", "ig", "instagramhandle", "handle", "insta"],
  email: ["email", "emailaddress", "mail", "emailid"],
  website: ["website", "url", "site", "web", "domain"],
  phone: ["phone", "phonewhatsapp", "whatsapp", "mobile", "phonenumber", "tel"],
  followers: ["followers", "igfollowers", "instagramfollowers"],
  productInterest: ["productinterest", "product", "products", "interest", "interestedin"],
  source: ["source", "leadsource", "foundvia"],
  firstContactAt: ["firstcontactdate", "firstcontact", "datecontacted", "contactdate", "firstcontacted"],
  primaryChannel: ["channel", "contactchannel"],
  status: ["status", "stage", "leadstatus"],
  estimatedQty: ["quantitypcs", "quantity", "qty", "estimatedqty", "pcs"],
  quotedPriceUsd: ["quotedpriceusdpc", "quotedpriceusd", "quotedprice", "priceusd", "unitprice", "price"],
  notes: ["notes", "note", "comments", "remarks"],
  tags: ["tags", "labels"],
  lostReason: ["lostreason", "reasonlost"],
};

const HEADER_TO_FIELD = new Map<string, ImportField>(
  (Object.entries(SYNONYMS) as [ImportField, string[]][]).flatMap(([field, names]) =>
    names.map((n) => [n, field] as const),
  ),
);

/** Calculated columns in the tracker; never imported and never count as "data". */
export const IGNORED_HEADERS = new Set([
  "", // "#"
  "followup13d",
  "followup27d",
  "followup314d",
  "ordervalueusd",
]);

export function isIgnoredHeader(h: RawCell): boolean {
  const k = normalizeHeader(h);
  return IGNORED_HEADERS.has(k) || /^followup\d/.test(k);
}

/** Finds the header row among the first rows: the one matching the most known lead columns (≥3). */
export function detectHeaderRow(rows: RawCell[][], scan = 15): number | null {
  let best: { index: number; score: number } | null = null;
  rows.slice(0, scan).forEach((row, index) => {
    const fields = new Set(row.map((c) => HEADER_TO_FIELD.get(normalizeHeader(c))).filter(Boolean));
    const score = fields.size;
    if (score >= 3 && (!best || score > best.score)) best = { index, score };
  });
  return (best as { index: number } | null)?.index ?? null;
}

/** A lead sheet must have a business-name column, not just ≥3 vaguely matching headers. */
export function isLeadHeader(headers: RawCell[]): boolean {
  return autoMap(headers).includes("businessName");
}

export function autoMap(headers: RawCell[]): ColumnMapping {
  const used = new Set<ImportField>();
  return headers.map((h) => {
    if (isIgnoredHeader(h)) return null;
    const field = HEADER_TO_FIELD.get(normalizeHeader(h));
    if (!field || used.has(field)) return null;
    used.add(field);
    return field;
  });
}

/** Tab "thehunar.pk" / "@thehunar.pk" / "thehunar-pk" → that workspace. */
export function matchWorkspaceByName<W extends { id: string; handle: string; slug: string }>(
  tabName: string,
  workspaces: W[],
): W | null {
  const k = tabName.trim().replace(/^@/, "").toLowerCase();
  const loose = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  return (
    workspaces.find((w) => w.handle.toLowerCase() === k || w.slug.toLowerCase() === k) ??
    workspaces.find((w) => loose(w.handle) === loose(k)) ??
    null
  );
}

/** True when every non-calculated cell is empty (the tracker has 200 pre-formatted rows). */
export function isEmptyRow(row: RawCell[], headers: RawCell[]): boolean {
  return row.every((cell, i) => isIgnoredHeader(headers[i] ?? "") || cell === null || String(cell).trim() === "");
}

// ───────────────────────── Row normalization ─────────────────────────

const STATUS_ALIASES: Record<string, LeadStatus> = {
  new: "NOT_CONTACTED",
  notcontacted: "NOT_CONTACTED",
  contacted: "MESSAGED",
  sent: "MESSAGED",
  sample: "SAMPLE_SENT",
  samplesent: "SAMPLE_SENT",
  won: "ORDER",
  ordered: "ORDER",
  closed: "ORDER",
  dead: "LOST",
};

const TYPE_ALIASES: Record<string, LeadType> = {
  amazon: "AMAZON_SELLER",
  amazonseller: "AMAZON_SELLER",
  fitnessstudio: "FITNESS_STUDIO",
  studio: "FITNESS_STUDIO",
  barber: "BARBER_SHOP",
  barbershop: "BARBER_SHOP",
  dental: "DENTAL_SUPPLIER",
  dentalsupplier: "DENTAL_SUPPLIER",
  wholesaler: "DISTRIBUTOR",
  wholesale: "DISTRIBUTOR",
  store: "SHOP",
  retailer: "SHOP",
  boxinggym: "GYM",
  mmagym: "GYM",
  beautysalon: "SALON",
};

const SOURCE_ALIASES: Record<string, LeadSource> = {
  ig: "INSTAGRAM",
  googlemaps: "GOOGLE",
  importyeti: "IMPORTYETI",
  tradefair: "TRADE_FAIR",
  expo: "TRADE_FAIR",
  exhibition: "TRADE_FAIR",
};

const CHANNEL_ALIASES: Record<string, Channel> = {
  dm: "INSTAGRAM_DM",
  instagram: "INSTAGRAM_DM",
  instagramdm: "INSTAGRAM_DM",
  igdm: "INSTAGRAM_DM",
  wa: "WHATSAPP",
  call: "PHONE",
  phonecall: "PHONE",
  linkedin: "OTHER",
};

/** JSON-safe normalized lead (dates as ISO strings) — crosses the server/client boundary. */
export type ImportLeadData = {
  businessName: string;
  type: LeadType;
  country: string | null;
  contactPerson: string | null;
  instagram: string | null;
  email: string | null;
  website: string | null;
  websiteDomain: string | null;
  phone: string | null;
  followers: number | null;
  productInterest: string | null;
  source: LeadSource;
  firstContactAt: string | null;
  lastContactAt: string | null;
  nextFollowUpAt: string | null;
  primaryChannel: Channel | null;
  status: LeadStatus;
  estimatedQty: number | null;
  quotedPriceUsd: number | null;
  notes: string | null;
  tags: string[];
  lostReason: string | null;
};

export type NormalizedRow = { data: ImportLeadData; warnings: string[]; errors: string[] };

const text = (c: RawCell | undefined): string | null => {
  if (c === null || c === undefined) return null;
  const s = String(c).trim();
  return s ? s : null;
};

export function normalizeRow(cells: RawCell[], mapping: ColumnMapping, tz: string): NormalizedRow {
  const warnings: string[] = [];
  const errors: string[] = [];
  const get = (field: ImportField): RawCell | undefined => {
    const i = mapping.indexOf(field);
    return i === -1 ? undefined : cells[i];
  };

  const businessName = text(get("businessName"));
  if (!businessName) errors.push("Missing business name");

  const enumField = <T extends string>(field: ImportField, values: readonly T[], aliases: Record<string, T>, fallback: T) => {
    const raw = text(get(field));
    if (!raw) return fallback;
    const v = matchEnumLabel(raw, values, aliases);
    if (!v) warnings.push(`Unknown ${IMPORT_FIELDS[field].toLowerCase()} "${raw}" → ${fallback.toLowerCase().replace(/_/g, " ")}`);
    return v ?? fallback;
  };

  const type = enumField("type", LEAD_TYPES, TYPE_ALIASES, "OTHER");
  const source = enumField("source", LEAD_SOURCES, SOURCE_ALIASES, "OTHER");
  const status = enumField("status", LEAD_STATUSES, STATUS_ALIASES, "NOT_CONTACTED");

  const channelRaw = text(get("primaryChannel"));
  const primaryChannel = channelRaw ? matchEnumLabel(channelRaw, CHANNELS, CHANNEL_ALIASES) : null;
  if (channelRaw && !primaryChannel) warnings.push(`Unknown channel "${channelRaw}" (left empty)`);

  const countryRaw = text(get("country"));
  const country = resolveCountry(countryRaw);
  if (countryRaw && !country) warnings.push(`Unrecognised country "${countryRaw}" (left empty)`);

  const emailRaw = text(get("email"));
  const email = normalizeEmail(emailRaw);
  if (emailRaw && !email) warnings.push(`Invalid email "${emailRaw}" (left empty)`);

  const igRaw = text(get("instagram"));
  const instagram = normalizeInstagram(igRaw);
  if (igRaw && !instagram) warnings.push(`Invalid Instagram handle "${igRaw}" (left empty)`);

  const siteRaw = text(get("website"));
  const website = normalizeWebsite(siteRaw);
  if (siteRaw && !website) warnings.push(`Invalid website "${siteRaw}" (left empty)`);

  const phoneRaw = get("phone");
  const phone = normalizePhone(phoneRaw ?? null, country);
  if (phone.value && !phone.valid) warnings.push(`Phone "${String(phoneRaw)}" couldn't be verified for WhatsApp`);

  const num = (field: ImportField, { int }: { int: boolean }) => {
    const raw = get(field);
    if (raw === null || raw === undefined || String(raw).trim() === "") return null;
    const n = parseNumber(raw);
    if (n === null || n < 0) {
      warnings.push(`${IMPORT_FIELDS[field]}: "${String(raw)}" isn't a number (left empty)`);
      return null;
    }
    return int ? Math.round(n) : Math.round(n * 100) / 100;
  };

  const dateRaw = get("firstContactAt");
  let firstContactAt: Date | null = null;
  if (dateRaw !== null && dateRaw !== undefined && String(dateRaw).trim() !== "") {
    const cal = typeof dateRaw === "number" ? excelSerialToDate(dateRaw) : parseDateText(dateRaw);
    if (cal) firstContactAt = zonedMidnight(cal, tz);
    else warnings.push(`First contact date "${String(dateRaw)}" not recognised (left empty)`);
  }

  const contacted = status !== "NOT_CONTACTED";
  const nextFollowUpAt =
    status === "MESSAGED" && firstContactAt ? addDays(firstContactAt, FIRST_FOLLOW_UP_DAYS) : null;

  return {
    data: {
      businessName: businessName ?? "",
      type,
      country,
      contactPerson: text(get("contactPerson")),
      instagram,
      email,
      website,
      websiteDomain: websiteDomain(website),
      phone: phone.value,
      followers: num("followers", { int: true }),
      productInterest: text(get("productInterest")),
      source,
      firstContactAt: firstContactAt?.toISOString() ?? null,
      lastContactAt: contacted && firstContactAt ? firstContactAt.toISOString() : null,
      nextFollowUpAt: nextFollowUpAt?.toISOString() ?? null,
      primaryChannel,
      status,
      estimatedQty: num("estimatedQty", { int: true }),
      quotedPriceUsd: num("quotedPriceUsd", { int: false }),
      notes: text(get("notes")),
      tags: parseTags(text(get("tags"))),
      lostReason: text(get("lostReason")),
    },
    warnings,
    errors,
  };
}

/** The example rows that ship in each tab of the tracker template. */
const EXAMPLE_NAMES = new Set(["iron fist boxing", "northside moto co.", "northside moto co", "sharp edge barber supply"]);

export function isExampleLead(businessName: string): boolean {
  return EXAMPLE_NAMES.has(businessName.trim().toLowerCase());
}
