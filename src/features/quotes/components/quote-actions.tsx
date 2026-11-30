"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Download, Mail, PackagePlus } from "lucide-react";
import { toast } from "sonner";
import type { QuoteStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { SendContext } from "@/features/email/send";
import { ComposeEmailDialog, type ComposeDraft } from "@/features/email/components/compose-email-dialog";
import { QUOTE_STATUS_LABEL, QUOTE_STATUSES } from "@/features/sales/schemas";
import { setQuoteStatus } from "@/features/quotes/actions";

type Props = {
  ws: string;
  quote: { id: string; number: string; status: QuoteStatus };
  lead: { id: string; businessName: string };
  emailCtx: SendContext;
};

export function QuoteActions({ ws, quote, lead, emailCtx }: Props) {
  const [draft, setDraft] = useState<ComposeDraft | null>(null);
  const [pending, start] = useTransition();

  const emailQuote = () => {
    // Prefer a Quote template; otherwise a short default the user can edit.
    const t = emailCtx.templates.find((x) => x.category === "QUOTE");
    setDraft({
      templateId: t?.id ?? null,
      subject: t?.subject ?? `Quote ${quote.number} for {{businessName}}`,
      body:
        t?.body ??
        `Hi {{contactPerson}},\n\nThanks for your interest. Please find our quote ${quote.number} attached.\n\nHappy to adjust quantities or send a sample first. Just reply to this email.\n\n{{signature}}`,
      quote: { id: quote.id, number: quote.number },
    });
  };

  const changeStatus = (s: string) =>
    start(async () => {
      const res = await setQuoteStatus(ws, quote.id, s as QuoteStatus);
      if (!res.ok) return void toast.error(res.error);
      toast.success(`Quote marked ${QUOTE_STATUS_LABEL[s as QuoteStatus]}`);
    });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={quote.status} onValueChange={changeStatus} disabled={pending}>
        <SelectTrigger size="sm" className="w-32" aria-label="Quote status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {QUOTE_STATUSES.map((s) => (
            <SelectItem key={s} value={s} disabled={s === "DRAFT" && quote.status !== "DRAFT"}>
              {QUOTE_STATUS_LABEL[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button asChild size="sm" variant="outline">
        <a href={`/${ws}/quotes/${quote.id}/pdf`}>
          <Download aria-hidden className="size-4" /> Download PDF
        </a>
      </Button>
      <Button size="sm" variant="outline" onClick={emailQuote}>
        <Mail aria-hidden className="size-4" /> Email quote
      </Button>
      {quote.status === "ACCEPTED" && (
        <Button asChild size="sm">
          <Link href={`/${ws}/orders/new?leadId=${lead.id}&quoteId=${quote.id}`}>
            <PackagePlus aria-hidden className="size-4" /> Create order
          </Link>
        </Button>
      )}
      {draft && <ComposeEmailDialog ws={ws} leadId={lead.id} businessName={lead.businessName} ctx={emailCtx} draft={draft} onClosed={() => setDraft(null)} />}
    </div>
  );
}
