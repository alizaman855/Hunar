import "server-only";
import { notFound } from "next/navigation";
import type { Prisma, Quote } from "@prisma/client";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { senderAddress } from "@/server/email";
import { getSettings } from "@/server/settings";
import { formatDate } from "@/lib/format";
import { countryName } from "@/lib/countries";
import type { QuoteItem } from "@/features/sales/money";
import { advanceLeadStatus, num } from "@/features/sales/server";
import { buildQuotePdf } from "@/features/quotes/pdf";

export const quoteItems = (q: Pick<Quote, "items">) => q.items as unknown as QuoteItem[];

export async function listQuotes(workspaceId: string) {
  const rows = await db.quote.findMany({
    where: { lead: { workspaceId } },
    orderBy: { createdAt: "desc" },
    take: 500,
    include: { lead: { select: { id: true, businessName: true } }, _count: { select: { orders: true } } },
  });
  return rows.map((q) => ({ ...q, totalUsd: num(q.totalUsd), items: undefined }));
}

export async function getQuote(workspaceId: string, id: string) {
  const q = await db.quote.findFirst({
    where: { id, lead: { workspaceId } },
    include: { lead: true, orders: { select: { id: true, number: true, status: true } } },
  });
  if (!q) notFound();
  return {
    ...q,
    items: quoteItems(q),
    totalUsd: num(q.totalUsd),
    lead: { ...q.lead, quotedPriceUsd: undefined },
  };
}

/** Bytes + file name for a quote's PDF (download route and email attachment). */
export async function quotePdf(quoteId: string, workspaceId?: string): Promise<{ fileName: string; bytes: Uint8Array } | null> {
  const q = await db.quote.findFirst({
    where: { id: quoteId, ...(workspaceId ? { lead: { workspaceId } } : {}) },
    include: { lead: { include: { workspace: true } } },
  });
  if (!q) return null;
  const tz = (await getSettings()).businessTimezone;
  const ws = q.lead.workspace;
  const bytes = await buildQuotePdf({
    number: q.number,
    date: formatDate(q.createdAt, tz),
    validUntil: q.validUntil ? formatDate(q.validUntil, tz) : null,
    items: quoteItems(q),
    totalUsd: num(q.totalUsd),
    terms: q.terms,
    brand: {
      name: ws.fromName,
      tagline: ws.defaultSignature?.split("\n")[1]?.trim() || null,
      email: senderAddress(),
      whatsapp: env().BUSINESS_WHATSAPP ?? null,
      instagram: `instagram.com/${ws.handle}`,
    },
    lead: {
      businessName: q.lead.businessName,
      contactPerson: q.lead.contactPerson,
      email: q.lead.email,
      country: q.lead.country ? (countryName(q.lead.country) ?? q.lead.country) : null,
      website: q.lead.websiteDomain ?? q.lead.website,
    },
  });
  return { fileName: `${q.number}.pdf`, bytes };
}

/**
 * Quote went out (emailed, or marked Sent by hand): Draft → Sent, QUOTE_SENT
 * activity, lead moves forward to Quoted. Accepted/Rejected quotes keep their status.
 */
export async function markQuoteSent(tx: Prisma.TransactionClient, quoteId: string, opts: { actor: string; via: string; now?: Date }) {
  const now = opts.now ?? new Date();
  const q = await tx.quote.findUniqueOrThrow({ where: { id: quoteId }, include: { lead: true } });
  if (q.status === "DRAFT") await tx.quote.update({ where: { id: q.id }, data: { status: "SENT", sentAt: now } });
  await tx.activity.create({
    data: { leadId: q.leadId, type: "QUOTE_SENT", content: `${q.number} · $${num(q.totalUsd).toFixed(2)}`, metadata: { quoteId: q.id, via: opts.via }, createdByEmail: opts.actor },
  });
  await advanceLeadStatus(tx, q.lead, "QUOTED", { actor: opts.actor, via: opts.via, now });
  await tx.lead.update({ where: { id: q.leadId }, data: { lastContactAt: now } });
}
