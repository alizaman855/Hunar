import "server-only";
import type { Prisma } from "@prisma/client";
import { parseDateText, zonedMidnight } from "@/lib/dates";
import { resolveCountry } from "@/lib/countries";
import {
  normalizeEmail,
  normalizeInstagram,
  normalizePhone,
  normalizeWebsite,
  websiteDomain,
} from "@/features/leads/normalize";
import type { LeadPatchInput } from "@/features/leads/schemas";

type FieldErrors = Record<string, string[]>;

/**
 * Turns validated raw input into DB-ready lead data: normalizes identifiers, resolves
 * the country, and converts date inputs to midnight in the business timezone.
 * Only keys present in `input` are returned, so it serves creates and patches alike.
 * `status` is handled separately (it has side effects; see status.ts).
 */
export function toLeadData(
  input: LeadPatchInput,
  ctx: { tz: string; existingCountry?: string | null },
): { data: Prisma.LeadUncheckedUpdateInput; errors: FieldErrors } {
  const data: Prisma.LeadUncheckedUpdateInput = {};
  const errors: FieldErrors = {};
  const has = <K extends keyof LeadPatchInput>(k: K) => Object.prototype.hasOwnProperty.call(input, k);
  const blank = (v: string | null | undefined) => v === null || v === undefined || v.trim() === "";

  const passthrough = [
    "businessName",
    "type",
    "contactPerson",
    "followers",
    "productInterest",
    "estimatedQty",
    "quotedPriceUsd",
    "source",
    "primaryChannel",
    "lostReason",
    "tags",
    "notes",
    "personalLine",
    "doNotContact",
  ] as const;
  for (const key of passthrough) {
    if (!has(key)) continue;
    const value = input[key];
    (data as Record<string, unknown>)[key] = typeof value === "string" && value.trim() === "" ? null : value;
  }

  let country = ctx.existingCountry ?? null;
  if (has("country")) {
    if (blank(input.country)) {
      data.country = country = null;
    } else {
      const code = resolveCountry(input.country);
      if (code) data.country = country = code;
      else errors.country = [`Unknown country "${input.country}"`];
    }
  }

  if (has("email")) {
    if (blank(input.email)) data.email = null;
    else {
      const email = normalizeEmail(input.email);
      if (email) data.email = email;
      else errors.email = ["Invalid email address"];
    }
  }

  if (has("instagram")) {
    if (blank(input.instagram)) data.instagram = null;
    else {
      const handle = normalizeInstagram(input.instagram);
      if (handle) data.instagram = handle;
      else errors.instagram = ["Invalid Instagram handle"];
    }
  }

  if (has("website")) {
    if (blank(input.website)) {
      data.website = null;
      data.websiteDomain = null;
    } else {
      const website = normalizeWebsite(input.website);
      if (website) {
        data.website = website;
        data.websiteDomain = websiteDomain(website);
      } else errors.website = ["Invalid website"];
    }
  }

  if (has("phone")) {
    data.phone = blank(input.phone) ? null : normalizePhone(input.phone, country).value;
  }

  for (const key of ["firstContactAt", "nextFollowUpAt"] as const) {
    if (!has(key)) continue;
    const value = input[key];
    if (!value) {
      data[key] = null;
      continue;
    }
    const cal = parseDateText(value);
    if (cal) data[key] = zonedMidnight(cal, ctx.tz);
    else errors[key] = ["Invalid date"];
  }

  return { data, errors };
}
