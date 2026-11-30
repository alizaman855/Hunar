import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { addDays, toDateInputValue } from "@/lib/dates";
import { requireWorkspace } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { db } from "@/server/db";
import { DEFAULT_QUOTE_TERMS } from "@/features/sales/money";
import { QuoteForm } from "@/features/quotes/components/quote-form";

export const metadata: Metadata = { title: "New quote" };

type Props = { params: Promise<{ ws: string }>; searchParams: Promise<{ leadId?: string }> };

export default async function NewQuotePage({ params, searchParams }: Props) {
  const { ws } = await params;
  const { leadId } = await searchParams;
  const { workspace } = await requireWorkspace(ws);
  const lead = leadId
    ? await db.lead.findFirst({
        where: { id: leadId, workspaceId: workspace.id },
        select: { id: true, businessName: true, productInterest: true, estimatedQty: true, quotedPriceUsd: true },
      })
    : null;
  if (!lead) notFound();
  const tz = await getBusinessTimezone();

  return (
    <>
      <Link href={`/${ws}/leads/${lead.id}`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft aria-hidden className="size-4" /> {lead.businessName}
      </Link>
      <PageHeader title="New quote" description={`For ${lead.businessName} · numbered when created`} />
      <QuoteForm
        ws={ws}
        leadId={lead.id}
        initial={{
          // Start from what we know about the lead.
          items: lead.productInterest
            ? [{ product: lead.productInterest, qty: lead.estimatedQty ?? 100, unitPriceUsd: lead.quotedPriceUsd ? Number(lead.quotedPriceUsd) : 0 }]
            : [],
          terms: DEFAULT_QUOTE_TERMS,
          validUntil: toDateInputValue(addDays(new Date(), 30), tz),
        }}
      />
    </>
  );
}
