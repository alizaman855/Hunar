import type { Channel, LeadSource, LeadStatus, LeadType } from "@prisma/client";
import type { ImportLeadData } from "@/features/leads/import/mapping";

/** The subset of an existing lead that a merge reads. Decimals arrive as numbers. */
export type MergeTarget = {
  type: LeadType;
  source: LeadSource;
  status: LeadStatus;
  country: string | null;
  contactPerson: string | null;
  instagram: string | null;
  email: string | null;
  website: string | null;
  websiteDomain: string | null;
  phone: string | null;
  followers: number | null;
  productInterest: string | null;
  primaryChannel: Channel | null;
  estimatedQty: number | null;
  quotedPriceUsd: number | null;
  lostReason: string | null;
  notes: string | null;
  tags: string[];
  firstContactAt: Date | null;
  lastContactAt: Date | null;
  nextFollowUpAt: Date | null;
};

export type MergePatch = Partial<
  Omit<MergeTarget, "firstContactAt" | "lastContactAt" | "nextFollowUpAt"> & {
    firstContactAt: Date;
    lastContactAt: Date;
    nextFollowUpAt: Date;
  }
>;

const FILL_IF_EMPTY = [
  "country",
  "contactPerson",
  "instagram",
  "email",
  "website",
  "websiteDomain",
  "phone",
  "followers",
  "productInterest",
  "primaryChannel",
  "estimatedQty",
  "quotedPriceUsd",
  "lostReason",
] as const;

/**
 * Non-destructive merge: never overwrites a value the existing lead already has.
 *  • empty fields are filled from the import
 *  • type/source replace only "OTHER"
 *  • status moves forward only from NOT_CONTACTED
 *  • tags are unioned, notes appended, contact dates widened
 */
export function mergeLeadData(existing: MergeTarget, incoming: ImportLeadData): MergePatch {
  const patch: Record<string, unknown> = {};

  for (const field of FILL_IF_EMPTY) {
    const value = incoming[field];
    if ((existing[field] === null || existing[field] === "") && value !== null && value !== "") patch[field] = value;
  }

  if (existing.type === "OTHER" && incoming.type !== "OTHER") patch.type = incoming.type;
  if (existing.source === "OTHER" && incoming.source !== "OTHER") patch.source = incoming.source;
  if (existing.status === "NOT_CONTACTED" && incoming.status !== "NOT_CONTACTED") patch.status = incoming.status;

  const tags = [...new Set([...existing.tags, ...incoming.tags])];
  if (tags.length !== existing.tags.length) patch.tags = tags;

  const note = incoming.notes?.trim();
  if (note && !(existing.notes ?? "").includes(note)) {
    patch.notes = existing.notes ? `${existing.notes}\n\n${note}` : note;
  }

  const first = incoming.firstContactAt ? new Date(incoming.firstContactAt) : null;
  if (first && (!existing.firstContactAt || first < existing.firstContactAt)) patch.firstContactAt = first;

  const last = incoming.lastContactAt ? new Date(incoming.lastContactAt) : null;
  if (last && (!existing.lastContactAt || last > existing.lastContactAt)) patch.lastContactAt = last;

  if (!existing.nextFollowUpAt && incoming.nextFollowUpAt) patch.nextFollowUpAt = new Date(incoming.nextFollowUpAt);

  return patch as MergePatch;
}
