import type { Channel, LeadSource, LeadStatus, LeadType } from "@prisma/client";
import { toDateInputValue } from "@/lib/dates";
import { CHANNEL_LABEL, LEAD_SOURCE_LABEL, LEAD_STATUS_LABEL, LEAD_TYPE_LABEL } from "@/features/leads/constants";

export type ExportLead = {
  businessName: string;
  type: LeadType;
  country: string | null;
  contactPerson: string | null;
  instagram: string | null;
  email: string | null;
  website: string | null;
  phone: string | null;
  followers: number | null;
  productInterest: string | null;
  source: LeadSource;
  firstContactAt: Date | null;
  primaryChannel: Channel | null;
  status: LeadStatus;
  estimatedQty: number | null;
  quotedPriceUsd: number | null;
  tags: string[];
  nextFollowUpAt: Date | null;
  lastContactAt: Date | null;
  doNotContact: boolean;
  lostReason: string | null;
  notes: string | null;
};

/**
 * Column order and labels match the tracker, so an export re-imports cleanly
 * (status/type/source/channel are written as their labels, not enum names).
 */
const COLUMNS: [string, (l: ExportLead, tz: string) => string | number | null][] = [
  ["Brand / Business", (l) => l.businessName],
  ["Type", (l) => LEAD_TYPE_LABEL[l.type]],
  ["Country", (l) => l.country],
  ["Contact Person", (l) => l.contactPerson],
  ["Instagram", (l) => (l.instagram ? `@${l.instagram}` : null)],
  ["Email", (l) => l.email],
  ["Website", (l) => l.website],
  ["Phone", (l) => l.phone],
  ["Followers", (l) => l.followers],
  ["Product Interest", (l) => l.productInterest],
  ["Source", (l) => LEAD_SOURCE_LABEL[l.source]],
  ["First Contact Date", (l, tz) => toDateInputValue(l.firstContactAt, tz)],
  ["Channel", (l) => (l.primaryChannel ? CHANNEL_LABEL[l.primaryChannel] : null)],
  ["Status", (l) => LEAD_STATUS_LABEL[l.status]],
  ["Quantity (pcs)", (l) => l.estimatedQty],
  ["Quoted Price (USD/pc)", (l) => l.quotedPriceUsd],
  ["Tags", (l) => l.tags.join(", ")],
  ["Next Follow-up", (l, tz) => toDateInputValue(l.nextFollowUpAt, tz)],
  ["Last Contact", (l, tz) => toDateInputValue(l.lastContactAt, tz)],
  ["Do Not Contact", (l) => (l.doNotContact ? "Yes" : "")],
  ["Lost Reason", (l) => l.lostReason],
  ["Notes", (l) => l.notes],
];

/** Quotes a CSV cell and defuses spreadsheet formula injection (=, +, -, @ …). */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  let s = value;
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function leadsToCsv(leads: ExportLead[], tz: string): string {
  const lines = [COLUMNS.map(([h]) => csvCell(h)).join(",")];
  for (const lead of leads) lines.push(COLUMNS.map(([, get]) => csvCell(get(lead, tz))).join(","));
  // BOM so Excel opens UTF-8 (names with accents, emoji) correctly.
  return `﻿${lines.join("\r\n")}\r\n`;
}
