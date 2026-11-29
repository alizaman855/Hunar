import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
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
        <ArrowLeft className="size-4" /> Orders
      </Link>
      <PageHeader
        title={`Order ${o.number}`}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <OrderStatusPill status={o.status} />
            <Link href={`/${ws}/leads/${o.lead.id}`} className="hover:underline">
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

      <div className="mb-4 overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs">Product</TableHead>
              <TableHead className="text-right text-xs">Qty</TableHead>
              <TableHead className="text-right text-xs">Price / pc</TableHead>
              <TableHead className="text-right text-xs">Total</TableHead>
              <TableHead className="text-right text-xs">Supplier cost / pc</TableHead>
              <TableHead className="text-right text-xs">Line profit</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {o.items.map((i, idx) => {
              const profit = round2(lineTotal(i) - (i.qty * i.supplierCostPkr) / o.usdToPkrRate);
              return (
                <TableRow key={idx}>
                  <TableCell className="font-medium">{i.product}</TableCell>
                  <TableCell className="text-right tabular-nums">{i.qty}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatUsd(i.unitPriceUsd)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatUsd(lineTotal(i))}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatPkr(i.supplierCostPkr)}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", profit < 0 && "text-destructive")}>{formatUsd(profit)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <Card className="mb-6">
        <CardContent className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
          <Stat label="Total" value={formatUsd(o.totalUsd)} />
          <Stat label="Supplier cost" value={`${formatPkr(o.profit.costPkr)} · ${formatUsd(o.profit.costUsd)}`} />
          <Stat label="Profit" value={formatUsd(o.profit.profit)} bad={o.profit.profit < 0} />
          <Stat label="Margin" value={o.profit.marginPct !== null ? `${o.profit.marginPct}%` : "—"} />
          <Stat label="Rate (frozen)" value={`1 USD = Rs ${o.usdToPkrRate}`} />
        </CardContent>
      </Card>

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

function Stat({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("font-medium tabular-nums", bad && "text-destructive")}>{value}</p>
    </div>
  );
}
