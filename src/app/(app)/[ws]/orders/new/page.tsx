import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { requireWorkspace } from "@/server/auth/guards";
import { getSettings } from "@/server/settings";
import { db } from "@/server/db";
import { listProductOptions } from "@/features/suppliers/queries";
import { quoteItems } from "@/features/quotes/server";
import { OrderForm } from "@/features/orders/components/order-form";

export const metadata: Metadata = { title: "New order" };

type Props = { params: Promise<{ ws: string }>; searchParams: Promise<{ leadId?: string; quoteId?: string }> };

export default async function NewOrderPage({ params, searchParams }: Props) {
  const { ws } = await params;
  const { leadId, quoteId } = await searchParams;
  const { workspace } = await requireWorkspace(ws);
  const lead = leadId
    ? await db.lead.findFirst({ where: { id: leadId, workspaceId: workspace.id }, select: { id: true, businessName: true, productInterest: true, estimatedQty: true, quotedPriceUsd: true } })
    : null;
  if (!lead) notFound();
  const quote = quoteId ? await db.quote.findFirst({ where: { id: quoteId, leadId: lead.id } }) : null;
  const [products, settings] = await Promise.all([listProductOptions(), getSettings()]);

  const initialItems = quote
    ? quoteItems(quote).map((i) => ({ product: i.product, qty: i.qty, unitPriceUsd: i.unitPriceUsd }))
    : lead.productInterest
      ? [{ product: lead.productInterest, qty: lead.estimatedQty ?? 100, unitPriceUsd: lead.quotedPriceUsd ? Number(lead.quotedPriceUsd) : 0 }]
      : [];

  return (
    <>
      <Link href={`/${ws}/leads/${lead.id}`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft aria-hidden className="size-4" /> {lead.businessName}
      </Link>
      <PageHeader
        title="New order"
        description={`For ${lead.businessName}${quote ? ` · from quote ${quote.number}${quote.status !== "ACCEPTED" ? " (mark it Accepted first)" : ""}` : ""}`}
      />
      <OrderForm
        ws={ws}
        leadId={lead.id}
        quote={quote ? { id: quote.id, number: quote.number } : null}
        initialItems={initialItems}
        products={products}
        usdToPkr={Number(settings.usdToPkrRate)}
      />
    </>
  );
}
