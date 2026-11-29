"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatUsd } from "@/lib/format";
import { itemsTotal, lineTotal } from "@/features/sales/money";
import { createQuote, updateQuote } from "@/features/quotes/actions";

type Row = { product: string; description: string; qty: string; unitPriceUsd: string };
export type QuoteFormValues = { items: { product: string; description?: string | null; qty: number; unitPriceUsd: number }[]; terms: string; validUntil: string };

const toRow = (i: QuoteFormValues["items"][number]): Row => ({ product: i.product, description: i.description ?? "", qty: String(i.qty), unitPriceUsd: String(i.unitPriceUsd) });
const blank: Row = { product: "", description: "", qty: "", unitPriceUsd: "" };

type Props = { ws: string; leadId: string; quoteId?: string; initial: QuoteFormValues; readOnly?: boolean };

export function QuoteForm({ ws, leadId, quoteId, initial, readOnly }: Props) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(initial.items.length ? initial.items.map(toRow) : [{ ...blank }]);
  const [terms, setTerms] = useState(initial.terms);
  const [validUntil, setValidUntil] = useState(initial.validUntil);
  const [pending, start] = useTransition();

  const items = rows.map((r) => ({ product: r.product, description: r.description, qty: Number(r.qty) || 0, unitPriceUsd: Number(r.unitPriceUsd) || 0 }));
  const setRow = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const save = () =>
    start(async () => {
      const input = { items, terms, validUntil };
      if (quoteId) {
        const res = await updateQuote(ws, quoteId, input);
        if (!res.ok) return void toast.error(res.error);
        toast.success("Quote saved");
        router.refresh();
      } else {
        const res = await createQuote(ws, leadId, input);
        if (!res.ok) return void toast.error(res.error);
        toast.success(`Quote ${res.data.number} created`);
        router.push(`/${ws}/quotes/${res.data.id}`);
      }
    });

  return (
    <Card>
      <CardContent className="grid gap-4">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="pb-2 font-medium">Product / description</th>
                <th className="w-24 pb-2 font-medium">Qty</th>
                <th className="w-32 pb-2 font-medium">Unit (USD)</th>
                <th className="w-28 pb-2 text-right font-medium">Total</th>
                {!readOnly && <th className="w-10" />}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="align-top">
                  <td className="py-1.5 pr-2">
                    {readOnly ? (
                      <>
                        <p className="font-medium">{r.product}</p>
                        {r.description && <p className="text-xs text-muted-foreground">{r.description}</p>}
                      </>
                    ) : (
                      <div className="grid gap-1">
                        <Input value={r.product} onChange={(e) => setRow(i, { product: e.target.value })} placeholder="16oz boxing gloves, custom logo" aria-label="Product" />
                        <Input value={r.description} onChange={(e) => setRow(i, { description: e.target.value })} placeholder="Description (optional)" aria-label="Description" className="h-7 text-xs" />
                      </div>
                    )}
                  </td>
                  <td className="py-1.5 pr-2 tabular-nums">
                    {readOnly ? r.qty : <Input inputMode="numeric" value={r.qty} onChange={(e) => setRow(i, { qty: e.target.value })} aria-label="Quantity" />}
                  </td>
                  <td className="py-1.5 pr-2 tabular-nums">
                    {readOnly ? formatUsd(Number(r.unitPriceUsd)) : <Input inputMode="decimal" value={r.unitPriceUsd} onChange={(e) => setRow(i, { unitPriceUsd: e.target.value })} aria-label="Unit price USD" />}
                  </td>
                  <td className="py-1.5 pt-3 text-right tabular-nums">{formatUsd(lineTotal(items[i]!))}</td>
                  {!readOnly && (
                    <td className="py-1.5 text-right">
                      <Button size="icon" variant="ghost" className="size-8" aria-label="Remove item" disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                        <Trash2 className="size-4" />
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between">
          {!readOnly ? (
            <Button size="sm" variant="outline" onClick={() => setRows([...rows, { ...blank }])}>
              <Plus className="size-4" /> Add item
            </Button>
          ) : (
            <span />
          )}
          <p className="text-sm">
            Total <span className="ml-2 text-lg font-semibold tabular-nums">{formatUsd(itemsTotal(items))}</span>
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
          <div className="grid gap-1.5">
            <Label htmlFor="q-terms">Terms</Label>
            <Textarea id="q-terms" rows={4} value={terms} onChange={(e) => setTerms(e.target.value)} readOnly={readOnly} />
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="q-valid">Valid until</Label>
            <Input id="q-valid" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} readOnly={readOnly} />
          </div>
        </div>
        {!readOnly && (
          <div className="flex justify-end">
            <Button onClick={save} disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" />} {quoteId ? "Save quote" : "Create quote"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
