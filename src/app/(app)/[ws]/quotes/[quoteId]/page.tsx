import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { formatDate } from "@/lib/format";
import { toDateInputValue } from "@/lib/dates";
import { requireWorkspace } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { getSendContext } from "@/features/email/send";
import { getQuote } from "@/features/quotes/server";
import { QuoteForm } from "@/features/quotes/components/quote-form";
import { QuoteActions } from "@/features/quotes/components/quote-actions";
import { OrderStatusPill, QuoteStatusPill } from "@/features/sales/components/status-pills";

export const metadata: Metadata = { title: "Quote" };

type Props = { params: Promise<{ ws: string; quoteId: string }> };

export default async function QuotePage({ params }: Props) {
  const { ws, quoteId } = await params;
  const { workspace } = await requireWorkspace(ws);
  const [quote, tz] = await Promise.all([getQuote(workspace.id, quoteId), getBusinessTimezone()]);
  const emailCtx = await getSendContext(workspace, quote.lead);

  return (
    <>
      <Link href={`/${ws}/quotes`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft aria-hidden className="size-4" /> Quotes
      </Link>
      <PageHeader
        title={`Quote ${quote.number}`}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <QuoteStatusPill status={quote.status} />
            <Link href={`/${ws}/leads/${quote.lead.id}`} className="text-gold hover:underline">
              {quote.lead.businessName}
            </Link>
            · created {formatDate(quote.createdAt, tz)}
            {quote.sentAt && ` · sent ${formatDate(quote.sentAt, tz)}`}
          </span>
        }
        actions={
          <QuoteActions
            ws={ws}
            quote={{ id: quote.id, number: quote.number, status: quote.status }}
            lead={{ id: quote.lead.id, businessName: quote.lead.businessName }}
            emailCtx={emailCtx}
          />
        }
      />
      {quote.orders.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-card px-4 py-3">
          <span className="type-label">Orders</span>
          {quote.orders.map((o) => (
            <Link key={o.id} href={`/${ws}/orders/${o.id}`} className="inline-flex items-center gap-2 text-[13px] hover:underline">
              <span className="font-medium tabular-nums text-gold">{o.number}</span> <OrderStatusPill status={o.status} />
            </Link>
          ))}
        </div>
      )}
      {quote.status !== "DRAFT" && <p className="mb-3 text-[13px] text-muted-foreground">Sent quotes can&apos;t be edited. Create a new quote to change it.</p>}
      <QuoteForm
        key={quote.updatedAt.toISOString()}
        ws={ws}
        leadId={quote.lead.id}
        quoteId={quote.id}
        readOnly={quote.status !== "DRAFT"}
        initial={{ items: quote.items, terms: quote.terms ?? "", validUntil: toDateInputValue(quote.validUntil, tz) }}
      />
    </>
  );
}
