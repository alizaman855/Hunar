/**
 * ISO-2 country → IANA timezone used for a lead's sending window when the lead has
 * no explicit `timezone`. Multi-zone countries use their main business hub
 * (US → Chicago, so 9–17 local covers New York mornings and LA afternoons reasonably).
 */
const COUNTRY_TZ: Record<string, string> = {
  GB: "Europe/London",
  IE: "Europe/Dublin",
  US: "America/Chicago",
  CA: "America/Toronto",
  MX: "America/Mexico_City",
  BR: "America/Sao_Paulo",
  AR: "America/Argentina/Buenos_Aires",
  CL: "America/Santiago",
  CO: "America/Bogota",
  AE: "Asia/Dubai",
  SA: "Asia/Riyadh",
  QA: "Asia/Qatar",
  KW: "Asia/Kuwait",
  BH: "Asia/Bahrain",
  OM: "Asia/Muscat",
  PK: "Asia/Karachi",
  IN: "Asia/Kolkata",
  BD: "Asia/Dhaka",
  LK: "Asia/Colombo",
  SG: "Asia/Singapore",
  MY: "Asia/Kuala_Lumpur",
  HK: "Asia/Hong_Kong",
  CN: "Asia/Shanghai",
  JP: "Asia/Tokyo",
  KR: "Asia/Seoul",
  PH: "Asia/Manila",
  TH: "Asia/Bangkok",
  ID: "Asia/Jakarta",
  VN: "Asia/Ho_Chi_Minh",
  AU: "Australia/Sydney",
  NZ: "Pacific/Auckland",
  ZA: "Africa/Johannesburg",
  NG: "Africa/Lagos",
  KE: "Africa/Nairobi",
  EG: "Africa/Cairo",
  MA: "Africa/Casablanca",
  TR: "Europe/Istanbul",
  IL: "Asia/Jerusalem",
  RU: "Europe/Moscow",
  UA: "Europe/Kyiv",
  PL: "Europe/Warsaw",
  DE: "Europe/Berlin",
  FR: "Europe/Paris",
  ES: "Europe/Madrid",
  PT: "Europe/Lisbon",
  IT: "Europe/Rome",
  NL: "Europe/Amsterdam",
  BE: "Europe/Brussels",
  LU: "Europe/Luxembourg",
  CH: "Europe/Zurich",
  AT: "Europe/Vienna",
  CZ: "Europe/Prague",
  SK: "Europe/Bratislava",
  HU: "Europe/Budapest",
  RO: "Europe/Bucharest",
  BG: "Europe/Sofia",
  GR: "Europe/Athens",
  HR: "Europe/Zagreb",
  SI: "Europe/Ljubljana",
  RS: "Europe/Belgrade",
  DK: "Europe/Copenhagen",
  SE: "Europe/Stockholm",
  NO: "Europe/Oslo",
  FI: "Europe/Helsinki",
  IS: "Atlantic/Reykjavik",
  EE: "Europe/Tallinn",
  LV: "Europe/Riga",
  LT: "Europe/Vilnius",
  CY: "Asia/Nicosia",
  MT: "Europe/Malta",
};

/** Fallback when neither the lead's timezone nor its country is known. */
export const DEFAULT_RECIPIENT_TZ = "UTC";

function isValidTz(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function recipientTimezone(lead: { timezone: string | null; country: string | null }): string {
  if (lead.timezone && isValidTz(lead.timezone)) return lead.timezone;
  if (lead.country && COUNTRY_TZ[lead.country]) return COUNTRY_TZ[lead.country]!;
  return DEFAULT_RECIPIENT_TZ;
}
