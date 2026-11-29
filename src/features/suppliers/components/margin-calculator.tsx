"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatUsd } from "@/lib/format";
import { formatPkr, margin, tierPricePkr } from "@/features/sales/money";
import type { ProductOption } from "@/features/suppliers/queries";
import { Field } from "@/features/suppliers/components/supplier-forms";
import { cn } from "@/lib/utils";

/** Supplier product + selling price + quantity → cost, profit and margin. */
export function MarginCalculator({ products, usdToPkr }: { products: ProductOption[]; usdToPkr: number }) {
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("100");
  const product = products.find((p) => p.id === productId);
  const q = Math.max(0, Math.floor(Number(qty) || 0));
  const costPkr = product ? tierPricePkr(product, q) : null;
  const sell = Number(price) || 0;
  const m = costPkr !== null && sell > 0 && q > 0 ? margin(sell, costPkr, q, usdToPkr) : null;

  return (
    <Card>
      <CardHeader className="pb-0">
        <CardTitle className="text-sm">Margin calculator</CardTitle>
        <p className="text-xs text-muted-foreground">1 USD = Rs {usdToPkr} (Settings.usdToPkrRate). Uses the supplier&apos;s price tier for the quantity.</p>
      </CardHeader>
      <CardContent className="grid gap-4">
        {products.length === 0 ? (
          <p className="text-sm text-muted-foreground">Add a supplier product first.</p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
              <Field label="Supplier product" id="m-product">
                <Select value={productId} onValueChange={setProductId}>
                  <SelectTrigger id="m-product" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} · {p.supplierName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="My price (USD/pc)" id="m-price">
                <Input id="m-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="12.50" />
              </Field>
              <Field label="Quantity" id="m-qty">
                <Input id="m-qty" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} />
              </Field>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <Stat label="Supplier cost / pc" value={costPkr === null ? "No price set" : `${formatPkr(costPkr)} · ${m ? formatUsd(m.costUsdPerPc) : "—"}`} />
              <Stat label="Profit / pc" value={m ? formatUsd(m.profitPerPc) : "—"} bad={m ? m.profitPerPc < 0 : false} />
              <Stat label="Total profit" value={m ? formatUsd(m.totalProfit) : "—"} bad={m ? m.totalProfit < 0 : false} />
              <Stat label="Margin" value={m?.marginPct !== null && m ? `${m.marginPct}%` : "—"} bad={m ? m.profitPerPc < 0 : false} />
            </dl>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Stat({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  return (
    <div className="rounded-md border bg-muted/30 p-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("font-medium tabular-nums", bad && "text-destructive")}>{value}</dd>
    </div>
  );
}
