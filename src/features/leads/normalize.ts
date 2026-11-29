import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/min";

/**
 * Pure normalizers shared by forms, inline edits and the importer.
 * The normalized values are what duplicate detection compares.
 */

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;

export function normalizeEmail(input: string | null | undefined): string | null {
  if (!input) return null;
  const s = input.trim().replace(/^mailto:/i, "").split("?")[0]!.trim().toLowerCase();
  return EMAIL_RE.test(s) ? s : null;
}

const IG_RESERVED = new Set(["p", "reel", "reels", "stories", "explore", "accounts", "tv"]);

/** "@IronFist", "instagram.com/ironfist/", "https://www.instagram.com/ironfist?hl=en" → "ironfist" */
export function normalizeInstagram(input: string | null | undefined): string | null {
  if (!input) return null;
  let s = input.trim();
  const url = /instagram\.com\/([^/?#\s]+)/i.exec(s);
  if (url) s = url[1]!;
  s = s.replace(/^@+/, "").replace(/\/+$/, "").toLowerCase();
  if (IG_RESERVED.has(s)) return null;
  return /^[a-z0-9._]{1,30}$/.test(s) ? s : null;
}

/** Host without "www." and port, lowercase. null when the input isn't a usable URL/domain. */
export function websiteDomain(input: string | null | undefined): string | null {
  if (!input) return null;
  const s = input.trim();
  if (!s) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`);
    const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return null;
    if (host === "instagram.com" || host.endsWith(".instagram.com")) return null;
    return host;
  } catch {
    return null;
  }
}

/** Website as a clickable URL ("ironfist.co.uk" → "https://ironfist.co.uk"). */
export function normalizeWebsite(input: string | null | undefined): string | null {
  if (!input) return null;
  const s = input.trim();
  if (!websiteDomain(s)) return null;
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}

/** Email's domain, for domain-level suppressions. */
export function emailDomain(email: string | null | undefined): string | null {
  return email?.split("@")[1]?.toLowerCase() ?? null;
}

/**
 * Phone → E.164 using the lead's country as a hint ("07700 900123" + GB → "+447700900123").
 * Returns the cleaned input when it can't be parsed, so nothing typed is lost.
 */
export function normalizePhone(
  input: string | number | null | undefined,
  country?: string | null,
): { value: string | null; valid: boolean } {
  if (input === null || input === undefined) return { value: null, valid: false };
  // A leading apostrophe comes from our CSV export's formula-injection guard.
  const raw = String(input).trim().replace(/^'/, "");
  if (!raw) return { value: null, valid: false };
  const cleaned = raw.replace(/^00/, "+");
  const parsed = parsePhoneNumberFromString(cleaned, (country ?? undefined) as CountryCode | undefined);
  if (parsed?.isValid()) return { value: parsed.number, valid: true };
  return { value: cleaned.replace(/[^\d+]/g, "") || null, valid: false };
}

/** wa.me wants digits only, with the country code. */
export function whatsappLink(phoneE164: string | null | undefined, text: string): string | null {
  const digits = phoneE164?.replace(/\D/g, "");
  if (!digits || digits.length < 8) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/** "$18.50", "12,000", "12k", "1.2M", 85 → number. */
export function parseNumber(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") return Number.isFinite(input) ? input : null;
  const s = input.trim().toLowerCase().replace(/[$€£,\s]|usd|pcs?|\/pc/g, "");
  if (!s) return null;
  const m = /^(-?\d+(?:\.\d+)?)([km])?$/.exec(s);
  if (!m) return null;
  const n = Number(m[1]) * (m[2] === "k" ? 1_000 : m[2] === "m" ? 1_000_000 : 1);
  return Number.isFinite(n) ? n : null;
}

export function parseTags(input: string | null | undefined): string[] {
  if (!input) return [];
  return [
    ...new Set(
      input
        .split(/[,;|#\n]/)
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}

/** Matches a free-text label to an enum value: "Amazon seller" → AMAZON_SELLER. */
export function matchEnumLabel<T extends string>(
  input: string | null | undefined,
  values: readonly T[],
  aliases: Record<string, T> = {},
): T | null {
  if (!input) return null;
  const k = input.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!k) return null;
  if (aliases[k]) return aliases[k];
  return values.find((v) => v.toLowerCase().replace(/_/g, "") === k) ?? null;
}
