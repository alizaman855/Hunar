import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { emailDomain } from "@/features/leads/normalize";

export type MatchField = "email" | "instagram" | "domain";
export type DedupeKeys = { email?: string | null; instagram?: string | null; websiteDomain?: string | null };

export type DuplicateMatch = {
  id: string;
  businessName: string;
  workspaceId: string;
  workspaceHandle: string;
  workspaceSlug: string;
  matchedOn: MatchField[];
};

type Candidate = Omit<DuplicateMatch, "matchedOn"> & { keys: DedupeKeys };

/**
 * Loads every existing lead (in ANY workspace) that shares an email, Instagram handle
 * or website domain with any of the given keys. One query for a whole import batch.
 * Keys must already be normalized (normalize.ts).
 */
export async function loadCandidates(keysList: DedupeKeys[], excludeIds: string[] = []): Promise<Candidate[]> {
  const collect = (pick: (k: DedupeKeys) => string | null | undefined) =>
    [...new Set(keysList.map(pick).filter((v): v is string => Boolean(v)))];
  const emails = collect((k) => k.email);
  const handles = collect((k) => k.instagram);
  const domains = collect((k) => k.websiteDomain);

  const or: Prisma.LeadWhereInput[] = [];
  if (emails.length) or.push({ email: { in: emails } });
  if (handles.length) or.push({ instagram: { in: handles } });
  if (domains.length) or.push({ websiteDomain: { in: domains } });
  if (!or.length) return [];

  const rows = await db.lead.findMany({
    where: { OR: or, ...(excludeIds.length ? { id: { notIn: excludeIds } } : {}) },
    select: {
      id: true,
      businessName: true,
      email: true,
      instagram: true,
      websiteDomain: true,
      workspace: { select: { id: true, handle: true, slug: true } },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    businessName: r.businessName,
    workspaceId: r.workspace.id,
    workspaceHandle: r.workspace.handle,
    workspaceSlug: r.workspace.slug,
    keys: { email: r.email, instagram: r.instagram, websiteDomain: r.websiteDomain },
  }));
}

/** Which candidates match these keys, and on which fields. */
export function matchesFor(keys: DedupeKeys, candidates: Candidate[]): DuplicateMatch[] {
  const out: DuplicateMatch[] = [];
  for (const { keys: c, ...lead } of candidates) {
    const on: MatchField[] = [];
    if (keys.email && keys.email === c.email) on.push("email");
    if (keys.instagram && keys.instagram === c.instagram) on.push("instagram");
    if (keys.websiteDomain && keys.websiteDomain === c.websiteDomain) on.push("domain");
    if (on.length) out.push({ ...lead, matchedOn: on });
  }
  return out;
}

/** Duplicates for a single lead (create / edit forms). */
export async function findDuplicates(keys: DedupeKeys, excludeId?: string): Promise<DuplicateMatch[]> {
  return matchesFor(keys, await loadCandidates([keys], excludeId ? [excludeId] : []));
}

export type SuppressionHit = { reason: string; on: "email" | "domain"; value: string };
type SuppressionKeys = { email?: string | null; websiteDomain?: string | null };

/** Loads the suppressions relevant to a batch and returns a per-candidate lookup. */
export async function suppressionLookup(keysList: SuppressionKeys[]) {
  const emails = new Set<string>();
  const domains = new Set<string>();
  for (const k of keysList) {
    if (k.email) emails.add(k.email);
    const d = emailDomain(k.email);
    if (d) domains.add(d);
    if (k.websiteDomain) domains.add(k.websiteDomain);
  }
  if (!emails.size && !domains.size) return (): SuppressionHit | null => null;

  const rows = await db.suppression.findMany({
    where: { OR: [{ email: { in: [...emails] } }, { domain: { in: [...domains] } }] },
    select: { email: true, domain: true, reason: true },
  });
  const byEmail = new Map(rows.flatMap((r) => (r.email ? [[r.email, r.reason] as const] : [])));
  const byDomain = new Map(rows.flatMap((r) => (r.domain ? [[r.domain, r.reason] as const] : [])));

  return (k: SuppressionKeys): SuppressionHit | null => {
    if (k.email && byEmail.has(k.email)) return { reason: byEmail.get(k.email)!, on: "email", value: k.email };
    const d = emailDomain(k.email);
    if (d && byDomain.has(d)) return { reason: byDomain.get(d)!, on: "domain", value: d };
    if (k.websiteDomain && byDomain.has(k.websiteDomain)) {
      return { reason: byDomain.get(k.websiteDomain)!, on: "domain", value: k.websiteDomain };
    }
    return null;
  };
}
