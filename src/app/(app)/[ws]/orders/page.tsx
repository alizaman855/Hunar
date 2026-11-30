import type { Metadata } from "next";
import Link from "next/link";
import type { OrderStatus } from "@prisma/client";
import { ShoppingBag } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatUsd } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requireWorkspace } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { round2 } from "@/features/sales/money";
import { ORDER_STATUS_LABEL, ORDER_STATUSES } from "@/features/sales/schemas";
import { OrderStatusPill } from "@/features/sales/components/status-pills";
import { listOrders, type OrderFilter } from "@/features/orders/queries";
import { EmptyState } from "@/components/ui/empty-state";
import { Fact, segmentItem, segmentRail } from "@/features/sales/components/ledger";

export const metadata: Metadata = { title: "Orders" };

type Props = { params: Promise<{ ws: string }>; searchParams: Promise<{ status?: string }> };

const FILTERS: { value: string; label: string }[] = [
  { value: "", label: "All" },
  { value: "open", label: "Open" },
  ...ORDER_STATUSES.map((s) => ({ value: s.toLowerCase(), label: ORDER_STATUS_LABEL[s] })),
];

export default async function OrdersPage({ params, searchParams }: Props) {
  const { ws } = await params;
  const raw = ((await searchParams).status ?? "").toLowerCase();
  const filter: OrderFilter =
    raw === "open" ? "OPEN" : (ORDER_STATUSES as readonly string[]).includes(raw.toUpperCase()) ? (raw.toUpperCase() as OrderStatus) : undefined;
  const { workspace } = await requireWorkspace(ws);
  const [orders, tz] = await Promise.all([listOrders(workspace.id, filter), getBusinessTimezone()]);
  const live = orders.filter((o) => o.status !== "CANCELLED");
  const sum = (f: (o: (typeof orders)[number]) => number) => round2(live.reduce((s, o) => s + f(o), 0));
  const profitTotal = sum((o) => o.profit.profit);
  const outstandingTotal = sum((o) => o.outstandingUsd);

  return (
    <>
      <PageHeader
        title="Orders"
        description={`@${workspace.handle} · ${live.length} order${live.length === 1 ? "" : "s"} in this view (totals exclude cancelled)`}
      />
      {orders.length > 0 && (
        <dl className="mb-4 grid grid-cols-2 gap-x-6 gap-y-4 rounded-lg border bg-card p-4 sm:grid-cols-3">
          <Fact label="Total" tone="key">
            {formatUsd(sum((o) => o.totalUsd))}
          </Fact>
          <Fact label="Profit" tone={profitTotal < 0 ? "bad" : undefined}>
            {formatUsd(profitTotal)}
          </Fact>
          <Fact label="Outstanding" tone={outstandingTotal > 0 ? undefined : "muted"}>
            {formatUsd(outstandingTotal)}
          </Fact>
        </dl>
      )}
      <nav aria-label="Filter orders" className={`mb-3 ${segmentRail}`}>
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={f.value ? `/${ws}/orders?status=${f.value}` : `/${ws}/orders`}
            aria-current={raw === f.value ? "page" : undefined}
            className={segmentItem(raw === f.value)}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      {orders.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title={filter ? "No orders with this status" : "No orders yet"}
          description={filter ? "Try another status, or show every order." : "Create one from an accepted quote or a lead page."}
          action={
            <Button asChild variant="outline" size="sm">
              {filter ? <Link href={`/${ws}/orders`}>Show all orders</Link> : <Link href={`/${ws}/quotes`}>Go to quotes</Link>}
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Number</TableHead>
                <TableHead>Lead</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Profit</TableHead>
                <TableHead className="text-right">Outstanding</TableHead>
                <TableHead>Due</TableHead>
                <TableHead>Supplier</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <Link href={`/${ws}/orders/${o.id}`} className="font-medium tabular-nums hover:text-gold hover:underline">
                      {o.number}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Link href={`/${ws}/leads/${o.lead.id}`} className="hover:underline">
                      {o.lead.businessName}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <OrderStatusPill status={o.status} />
                  </TableCell>
                  <TableCell className="text-right">{formatUsd(o.totalUsd)}</TableCell>
                  <TableCell className={cn("text-right", o.profit.profit < 0 && "text-destructive")}>
                    {formatUsd(o.profit.profit)}
                    {o.profit.marginPct !== null && <span className="ml-1 text-muted-foreground">{o.profit.marginPct}%</span>}
                  </TableCell>
                  <TableCell className={cn("text-right", o.outstandingUsd > 0 && o.status !== "CANCELLED" ? "font-medium text-foreground" : "text-muted-foreground")}>
                    {formatUsd(o.outstandingUsd)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(o.dueDate, tz)}</TableCell>
                  <TableCell className="text-muted-foreground">{o.supplier?.name ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
