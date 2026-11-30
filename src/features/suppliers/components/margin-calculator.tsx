"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatUsd } from "@/lib/format";
import { formatPkr, margin, tierPricePkr } from "@/features/sales/money";
import type { ProductOption } from "@/features/suppliers/queries";
import { Field } from "@/features/suppliers/components/supplier-forms";
import { Fact } from "@/features/sales/components/ledger";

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
      <CardHeader>
        <CardTitle>Margin calculator</CardTitle>
        <p className="text-[13px] text-muted-foreground">1 USD = Rs {usdToPkr} (Settings.usdToPkrRate). Uses the supplier&apos;s price tier for the quantity.</p>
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
                <Input id="m-price" inputMode="decimal" className="tabular-nums" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="12.50" />
              </Field>
              <Field label="Quantity" id="m-qty">
                <Input id="m-qty" inputMode="numeric" className="tabular-nums" value={qty} onChange={(e) => setQty(e.target.value)} />
              </Field>
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border pt-4 sm:grid-cols-4">
              <Fact label="Supplier cost / pc" tone={costPkr === null ? "muted" : undefined}>
                {costPkr === null ? "No price set" : `${formatPkr(costPkr)} · ${m ? formatUsd(m.costUsdPerPc) : "—"}`}
              </Fact>
              <Fact label="Profit / pc" tone={m && m.profitPerPc < 0 ? "bad" : undefined}>
                {m ? formatUsd(m.profitPerPc) : "—"}
              </Fact>
              <Fact label="Total profit" tone={m ? (m.totalProfit < 0 ? "bad" : "key") : "muted"}>
                {m ? formatUsd(m.totalProfit) : "—"}
              </Fact>
              <Fact label="Margin" tone={m && m.profitPerPc < 0 ? "bad" : undefined}>
                {m?.marginPct !== null && m ? `${m.marginPct}%` : "—"}
              </Fact>
            </dl>
          </>
        )}
      </CardContent>
    </Card>
  );
}
