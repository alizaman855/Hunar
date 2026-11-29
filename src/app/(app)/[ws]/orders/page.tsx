import type { Metadata } from "next";
import Link from "next/link";
import type { OrderStatus } from "@prisma/client";
import { PageHeader } from "@/components/layout/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatUsd } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requireWorkspace } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { round2 } from "@/features/sales/money";
import { ORDER_STATUS_LABEL, ORDER_STATUSES } from "@/features/sales/schemas";
import { OrderStatusPill } from "@/features/sales/components/status-pills";
import { listOrders, type OrderFilter } from "@/features/orders/queries";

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

  return (
    <>
      <PageHeader
        title="Orders"
        description={`@${workspace.handle} · ${live.length} order${live.length === 1 ? "" : "s"} · ${formatUsd(sum((o) => o.totalUsd))} total · ${formatUsd(sum((o) => o.profit.profit))} profit · ${formatUsd(sum((o) => o.outstandingUsd))} outstanding (excl. cancelled)`}
      />
      <nav aria-label="Filter orders" className="mb-3 flex flex-wrap gap-1 rounded-md bg-muted p-0.5 text-sm sm:inline-flex">
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={f.value ? `/${ws}/orders?status=${f.value}` : `/${ws}/orders`}
            aria-current={raw === f.value ? "page" : undefined}
            className={cn("rounded px-2.5 py-1", raw === f.value ? "bg-background font-medium shadow-xs" : "text-muted-foreground hover:text-foreground")}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs">Number</TableHead>
              <TableHead className="text-xs">Lead</TableHead>
              <TableHead className="text-xs">Status</TableHead>
              <TableHead className="text-right text-xs">Total</TableHead>
              <TableHead className="text-right text-xs">Profit</TableHead>
              <TableHead className="text-right text-xs">Outstanding</TableHead>
              <TableHead className="text-xs">Due</TableHead>
              <TableHead className="text-xs">Supplier</TableHead>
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
                <TableCell className="text-right tabular-nums">{formatUsd(o.totalUsd)}</TableCell>
                <TableCell className={cn("text-right tabular-nums", o.profit.profit < 0 && "text-destructive")}>
                  {formatUsd(o.profit.profit)}
                  {o.profit.marginPct !== null && <span className="ml-1 text-xs text-muted-foreground">{o.profit.marginPct}%</span>}
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", o.outstandingUsd > 0 && o.status !== "CANCELLED" && "text-amber-700 dark:text-amber-300")}>
                  {formatUsd(o.outstandingUsd)}
                </TableCell>
                <TableCell className="text-xs whitespace-nowrap text-muted-foreground">{formatDate(o.dueDate, tz)}</TableCell>
                <TableCell className="text-sm">{o.supplier?.name ?? "—"}</TableCell>
              </TableRow>
            ))}
            {orders.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="h-24 text-center text-sm text-muted-foreground">
                  No orders{filter ? " with this status" : " yet. Create one from an accepted quote or a lead page"}.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
