"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatUsd } from "@/lib/format";
import { formatPkr, lineTotal, orderProfit, tierPricePkr } from "@/features/sales/money";
import type { ProductOption } from "@/features/suppliers/queries";
import { Field } from "@/features/suppliers/components/supplier-forms";
import { createOrder } from "@/features/orders/actions";
import { cn } from "@/lib/utils";

type Row = { product: string; qty: string; unitPriceUsd: string; supplierProductId: string; supplierCostPkr: string };
const blank: Row = { product: "", qty: "", unitPriceUsd: "", supplierProductId: "", supplierCostPkr: "" };

type Props = {
  ws: string;
  leadId: string;
  quote: { id: string; number: string } | null;
  initialItems: { product: string; qty: number; unitPriceUsd: number }[];
  products: ProductOption[];
  usdToPkr: number;
};

export function OrderForm({ ws, leadId, quote, initialItems, products, usdToPkr }: Props) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(
    initialItems.length ? initialItems.map((i) => ({ ...blank, product: i.product, qty: String(i.qty), unitPriceUsd: String(i.unitPriceUsd) })) : [{ ...blank }],
  );
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");
  const [pending, start] = useTransition();

  const items = rows.map((r) => ({
    product: r.product,
    qty: Number(r.qty) || 0,
    unitPriceUsd: Number(r.unitPriceUsd) || 0,
    supplierProductId: r.supplierProductId || null,
    supplierCostPkr: Number(r.supplierCostPkr) || 0,
  }));
  const totals = orderProfit(items, usdToPkr);
  const setRow = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  // Picking a supplier product fills the cost from its price tier for this quantity.
  const pickProduct = (i: number, id: string) => {
    const p = products.find((x) => x.id === id);
    const row = rows[i]!;
    if (!p) return setRow(i, { supplierProductId: "" });
    const cost = tierPricePkr(p, Number(row.qty) || 0);
    setRow(i, { supplierProductId: p.id, product: row.product || p.name, supplierCostPkr: cost !== null ? String(cost) : row.supplierCostPkr });
  };

  const save = () =>
    start(async () => {
      const res = await createOrder(ws, leadId, { quoteId: quote?.id ?? null, items, dueDate, notes });
      if (!res.ok) return void toast.error(res.error);
      toast.success(`Order ${res.data.number} created`);
      router.push(`/${ws}/orders/${res.data.id}`);
    });

  return (
    <Card>
      <CardContent className="grid gap-4">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="pb-2 font-medium">Product</th>
                <th className="w-56 pb-2 font-medium">Supplier product</th>
                <th className="w-20 pb-2 font-medium">Qty</th>
                <th className="w-28 pb-2 font-medium">Price (USD/pc)</th>
                <th className="w-32 pb-2 font-medium">Cost (PKR/pc)</th>
                <th className="w-24 pb-2 text-right font-medium">Total</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="py-1.5 pr-2">
                    <Input value={r.product} onChange={(e) => setRow(i, { product: e.target.value })} aria-label="Product" />
                  </td>
                  <td className="py-1.5 pr-2">
                    <Select value={r.supplierProductId || "none"} onValueChange={(v) => pickProduct(i, v === "none" ? "" : v)}>
                      <SelectTrigger className="w-full" aria-label="Supplier product">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">—</SelectItem>
                        {products.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name} · {p.supplierName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </td>
                  <td className="py-1.5 pr-2">
                    <Input inputMode="numeric" value={r.qty} onChange={(e) => setRow(i, { qty: e.target.value })} aria-label="Quantity" />
                  </td>
                  <td className="py-1.5 pr-2">
                    <Input inputMode="decimal" value={r.unitPriceUsd} onChange={(e) => setRow(i, { unitPriceUsd: e.target.value })} aria-label="Price USD" />
                  </td>
                  <td className="py-1.5 pr-2">
                    <Input inputMode="decimal" value={r.supplierCostPkr} onChange={(e) => setRow(i, { supplierCostPkr: e.target.value })} aria-label="Supplier cost PKR" />
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{formatUsd(lineTotal(items[i]!))}</td>
                  <td className="py-1.5 text-right">
                    <Button size="icon" variant="ghost" className="size-8" aria-label="Remove item" disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                      <Trash2 className="size-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <Button size="sm" variant="outline" onClick={() => setRows([...rows, { ...blank }])}>
            <Plus className="size-4" /> Add item
          </Button>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
            <dt className="text-muted-foreground">Total</dt>
            <dd className="text-right font-semibold tabular-nums">{formatUsd(totals.revenue)}</dd>
            <dt className="text-muted-foreground">Supplier cost</dt>
            <dd className="text-right tabular-nums">
              {formatPkr(totals.costPkr)} · {formatUsd(totals.costUsd)}
            </dd>
            <dt className="text-muted-foreground">Profit</dt>
            <dd className={cn("text-right font-medium tabular-nums", totals.profit < 0 && "text-destructive")}>{formatUsd(totals.profit)}</dd>
            <dt className="text-muted-foreground">Margin</dt>
            <dd className="text-right tabular-nums">{totals.marginPct !== null ? `${totals.marginPct}%` : "—"}</dd>
          </dl>
        </div>
        <p className="text-xs text-muted-foreground">Rate 1 USD = Rs {usdToPkr}, saved on the order so its profit doesn&apos;t change later.</p>
        <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
          <Field label="Due date" id="o-due">
            <Input id="o-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
          <Field label="Notes" id="o-notes">
            <Textarea id="o-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>
        <div className="flex justify-end">
          <Button onClick={save} disabled={pending}>
            {pending && <Loader2 className="size-4 animate-spin" />} Create order
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
