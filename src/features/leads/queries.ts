import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { db } from "@/server/db";

/**
 * Read models for lead pages. Every function takes the workspace id from
 * requireWorkspace() and filters on it. Decimals become numbers so the results
 * can cross into Client Components.
 */

const rowSelect = {
  id: true,
  businessName: true,
  type: true,
  status: true,
  country: true,
  contactPerson: true,
  instagram: true,
  email: true,
  website: true,
  phone: true,
  followers: true,
  productInterest: true,
  source: true,
  primaryChannel: true,
  tags: true,
  estimatedQty: true,
  quotedPriceUsd: true,
  firstContactAt: true,
  lastContactAt: true,
  nextFollowUpAt: true,
  doNotContact: true,
  emailBounced: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function listLeads(workspaceId: string) {
  const rows = await db.lead.findMany({
    where: { workspaceId },
    select: rowSelect,
    orderBy: { updatedAt: "desc" },
  });
  return rows.map((r) => ({
    ...r,
    quotedPriceUsd: r.quotedPriceUsd?.toNumber() ?? null,
    // Notes are only needed for search; keep the payload small.
    notes: r.notes ? r.notes.slice(0, 500) : null,
  }));
}
export type LeadRow = Awaited<ReturnType<typeof listLeads>>[number];

export async function listActiveSequences(workspaceId: string) {
  return db.sequence.findMany({
    where: { workspaceId, active: true },
    select: { id: true, name: true, _count: { select: { steps: true } } },
    orderBy: { name: "asc" },
  });
}
export type SequenceOption = Awaited<ReturnType<typeof listActiveSequences>>[number];

/** Cached per request: generateMetadata and the page share one query. */
export const getLeadDetail = cache(async (workspaceId: string, leadId: string) => {
  const lead = await db.lead.findFirst({
    where: { id: leadId, workspaceId },
    include: {
      activities: { orderBy: { createdAt: "desc" }, take: 200 },
      emails: {
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          direction: true,
          subject: true,
          bodyText: true,
          status: true,
          sentAt: true,
          receivedAt: true,
          createdAt: true,
          fromEmail: true,
          toEmail: true,
          error: true,
          readAt: true,
          isTest: true,
        },
      },
      enrollments: {
        orderBy: { createdAt: "desc" },
        include: { sequence: { select: { name: true, _count: { select: { steps: true } } } } },
      },
      quotes: { orderBy: { createdAt: "desc" } },
      samples: { orderBy: { createdAt: "desc" } },
      orders: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!lead) notFound();

  return {
    ...lead,
    quotedPriceUsd: lead.quotedPriceUsd?.toNumber() ?? null,
    quotes: lead.quotes.map((q) => ({ ...q, totalUsd: q.totalUsd.toNumber(), items: undefined })),
    samples: lead.samples.map((s) => ({ ...s, cost: s.cost?.toNumber() ?? null })),
    orders: lead.orders.map((o) => ({
      id: o.id,
      number: o.number,
      status: o.status,
      totalUsd: o.totalUsd.toNumber(),
      advancePaidUsd: o.advancePaidUsd.toNumber(),
      balancePaidUsd: o.balancePaidUsd.toNumber(),
      dueDate: o.dueDate,
      createdAt: o.createdAt,
    })),
  };
});
export type LeadDetail = Awaited<ReturnType<typeof getLeadDetail>>;
