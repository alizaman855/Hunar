import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatUsd } from "@/lib/format";
import { toDateInputValue } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { requireWorkspace } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { formatPkr, lineTotal, round2 } from "@/features/sales/money";
import { OrderStatusPill } from "@/features/sales/components/status-pills";
import { getOrder } from "@/features/orders/queries";
import { OrderEditor } from "@/features/orders/components/order-editor";
import { Fact } from "@/features/sales/components/ledger";

export const metadata: Metadata = { title: "Order" };

type Props = { params: Promise<{ ws: string; orderId: string }> };

export default async function OrderPage({ params }: Props) {
  const { ws, orderId } = await params;
  const { workspace } = await requireWorkspace(ws);
  const [o, tz] = await Promise.all([getOrder(workspace.id, orderId), getBusinessTimezone()]);
  const d = (v: Date | null) => toDateInputValue(v, tz);

  return (
    <>
      <Link href={`/${ws}/orders`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft aria-hidden className="size-4" /> Orders
      </Link>
      <PageHeader
        title={`Order ${o.number}`}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <OrderStatusPill status={o.status} />
            <Link href={`/${ws}/leads/${o.lead.id}`} className="text-gold hover:underline">
              {o.lead.businessName}
            </Link>
            {o.quote && (
              <Link href={`/${ws}/quotes/${o.quote.id}`} className="hover:underline">
                · quote {o.quote.number}
              </Link>
            )}
            · created {formatDate(o.createdAt, tz)}
            {o.supplier && (
              <Link href={`/${ws}/suppliers/${o.supplier.id}`} className="hover:underline">
                · {o.supplier.name}
              </Link>
            )}
          </span>
        }
      />

      <dl className="mb-6 grid grid-cols-2 gap-x-6 gap-y-4 rounded-lg border bg-card p-4 sm:grid-cols-3 lg:grid-cols-5">
        <Fact label="Total" tone="key">
          {formatUsd(o.totalUsd)}
        </Fact>
        <Fact label="Supplier cost">
          {formatPkr(o.profit.costPkr)} <span className="text-muted-foreground">· {formatUsd(o.profit.costUsd)}</span>
        </Fact>
        <Fact label="Profit" tone={o.profit.profit < 0 ? "bad" : undefined}>
          {formatUsd(o.profit.profit)}
        </Fact>
        <Fact label="Margin">{o.profit.marginPct !== null ? `${o.profit.marginPct}%` : "—"}</Fact>
        <Fact label="Rate (frozen)" tone="muted">
          1 USD = Rs {o.usdToPkrRate}
        </Fact>
      </dl>

      <h2 className="type-section-title mb-3">Items</h2>
      <div className="mb-6 overflow-hidden rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead className="text-right">Qty</TableHead>
              <TableHead className="text-right">Price / pc</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="text-right">Supplier cost / pc</TableHead>
              <TableHead className="text-right">Line profit</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {o.items.map((i, idx) => {
              const profit = round2(lineTotal(i) - (i.qty * i.supplierCostPkr) / o.usdToPkrRate);
              return (
                <TableRow key={idx}>
                  <TableCell className="font-medium">{i.product}</TableCell>
                  <TableCell className="text-right">{i.qty}</TableCell>
                  <TableCell className="text-right">{formatUsd(i.unitPriceUsd)}</TableCell>
                  <TableCell className="text-right">{formatUsd(lineTotal(i))}</TableCell>
                  <TableCell className="text-right text-muted-foreground">{formatPkr(i.supplierCostPkr)}</TableCell>
                  <TableCell className={cn("text-right", profit < 0 && "text-destructive")}>{formatUsd(profit)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <OrderEditor
        key={o.updatedAt.toISOString()}
        ws={ws}
        today={toDateInputValue(new Date(), tz)}
        order={{
          id: o.id,
          status: o.status,
          courier: o.courier ?? "",
          trackingNumber: o.trackingNumber ?? "",
          dueDate: d(o.dueDate),
          advancePaidUsd: o.advancePaidUsd,
          advancePaidAt: d(o.advancePaidAt),
          balancePaidUsd: o.balancePaidUsd,
          balancePaidAt: d(o.balancePaidAt),
          notes: o.notes ?? "",
          totalUsd: o.totalUsd,
        }}
      />
    </>
  );
}
