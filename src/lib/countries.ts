/**
 * Country name → ISO-3166 alpha-2, with no dependency: the name list comes from
 * Intl.DisplayNames, plus aliases for how people actually type countries.
 */

const ALIASES: Record<string, string> = {
  uk: "GB",
  "u.k.": "GB",
  "great britain": "GB",
  britain: "GB",
  england: "GB",
  scotland: "GB",
  wales: "GB",
  "northern ireland": "GB",
  gbr: "GB",
  usa: "US",
  "u.s.a.": "US",
  "u.s.": "US",
  us: "US",
  america: "US",
  "united states of america": "US",
  uae: "AE",
  "u.a.e.": "AE",
  emirates: "AE",
  dubai: "AE",
  "abu dhabi": "AE",
  are: "AE",
  ksa: "SA",
  "saudi": "SA",
  holland: "NL",
  "the netherlands": "NL",
  aus: "AU",
  oz: "AU",
  nz: "NZ",
  "south korea": "KR",
  korea: "KR",
  russia: "RU",
  turkey: "TR",
  turkiye: "TR",
  "türkiye": "TR",
  "czech republic": "CZ",
  czechia: "CZ",
  "hong kong": "HK",
  "ivory coast": "CI",
  vietnam: "VN",
  iran: "IR",
  syria: "SY",
  laos: "LA",
  moldova: "MD",
  bolivia: "BO",
  venezuela: "VE",
  tanzania: "TZ",
  macedonia: "MK",
  can: "CA",
  deu: "DE",
  germany: "DE",
  fra: "FR",
  pak: "PK",
  ind: "IN",
};

const ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Codes Intl knows that aren't ISO 3166-1 countries (reserved / pseudo-regions). */
const NOT_ISO = new Set(["UK", "AC", "CP", "CQ", "DG", "EA", "IC", "TA", "EU", "EZ", "UN", "QO", "XA", "XB", "ZZ"]);

function buildRegions(): { code: string; name: string }[] {
  const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
  const out: { code: string; name: string }[] = [];
  for (const a of ALPHA) {
    for (const b of ALPHA) {
      const code = a + b;
      let name: string | undefined;
      try {
        name = names.of(code);
      } catch {
        name = undefined;
      }
      // Skip unknown codes, the "Unknown Region"/EU/UN pseudo-regions and XK-style user codes.
      if (!name || name === code || /unknown|european union|united nations|eurozone/i.test(name)) continue;
      if (NOT_ISO.has(code)) continue;
      out.push({ code, name });
    }
  }
  return out.sort((x, y) => x.name.localeCompare(y.name));
}

let regions: { code: string; name: string }[] | undefined;
let byName: Map<string, string> | undefined;

/** All countries, sorted by English name. */
export function listCountries(): { code: string; name: string }[] {
  regions ??= buildRegions();
  return regions;
}

const key = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z.\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Resolves "UK", "U.S.A.", "united arab emirates", "gb" … → ISO-2, or null. */
export function resolveCountry(input: string | null | undefined): string | null {
  if (!input) return null;
  const raw = input.trim();
  if (!raw) return null;

  const k = key(raw);
  const alias = ALIASES[k] ?? ALIASES[k.replace(/\./g, "")];
  if (alias) return alias;

  if (!byName) {
    byName = new Map();
    for (const r of listCountries()) {
      byName.set(key(r.name), r.code);
      byName.set(key(r.name.replace(/\s*\(.*\)$/, "")), r.code); // "Myanmar (Burma)" → "myanmar"
      byName.set(key(r.name.replace(/&/g, "and")), r.code);
    }
  }
  const named = byName.get(k) ?? byName.get(k.replace(/^the /, ""));
  if (named) return named;

  if (/^[a-z]{2}$/i.test(raw)) {
    const code = raw.toUpperCase();
    if (listCountries().some((r) => r.code === code)) return code;
  }
  return null;
}

export function countryName(code: string | null | undefined): string {
  if (!code) return "";
  return listCountries().find((r) => r.code === code)?.name ?? code;
}

/** 🇬🇧-style flag from an ISO-2 code. */
export function countryFlag(code: string | null | undefined): string {
  if (!code || !/^[A-Z]{2}$/.test(code)) return "";
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}
