import "server-only";
import { notFound } from "next/navigation";
import type { Order, OrderStatus } from "@prisma/client";
import { db } from "@/server/db";
import { orderProfit, outstanding, type OrderItem } from "@/features/sales/money";
import { num } from "@/features/sales/server";

export const orderItems = (o: Pick<Order, "items">) => o.items as unknown as OrderItem[];

function money(o: Order) {
  const items = orderItems(o);
  const rate = num(o.usdToPkrRate);
  const totals = { totalUsd: num(o.totalUsd), advancePaidUsd: num(o.advancePaidUsd), balancePaidUsd: num(o.balancePaidUsd) };
  return { items, usdToPkrRate: rate, ...totals, outstandingUsd: outstanding(totals), profit: orderProfit(items, rate) };
}

export type OrderFilter = OrderStatus | "OPEN" | undefined;

export async function listOrders(workspaceId: string, filter: OrderFilter) {
  const rows = await db.order.findMany({
    where: {
      lead: { workspaceId },
      ...(filter === "OPEN" ? { status: { notIn: ["DELIVERED", "CANCELLED"] } } : filter ? { status: filter } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 500,
    include: { lead: { select: { id: true, businessName: true } }, supplier: { select: { name: true } } },
  });
  return rows.map((o) => ({ ...o, ...money(o) }));
}
export type OrderRow = Awaited<ReturnType<typeof listOrders>>[number];

export async function getOrder(workspaceId: string, id: string) {
  const o = await db.order.findFirst({
    where: { id, lead: { workspaceId } },
    include: { lead: { select: { id: true, businessName: true } }, quote: { select: { id: true, number: true } }, supplier: { select: { id: true, name: true } } },
  });
  if (!o) notFound();
  return { ...o, ...money(o) };
}
