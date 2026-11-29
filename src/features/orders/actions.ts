"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/action";
import { parseDateText, zonedMidnight } from "@/lib/dates";
import { db } from "@/server/db";
import { requireWorkspace } from "@/server/auth/guards";
import { getSettings } from "@/server/settings";
import { itemsTotal, round2 } from "@/features/sales/money";
import { orderCreateSchema, orderUpdateSchema, type OrderCreateInput, type OrderUpdateInput } from "@/features/sales/schemas";
import { advanceLeadStatus, nextDocNumber } from "@/features/sales/server";

function revalidate(ws: string, leadId: string, orderId?: string) {
  revalidatePath(`/${ws}/orders`);
  if (orderId) revalidatePath(`/${ws}/orders/${orderId}`);
  revalidatePath(`/${ws}/quotes`, "layout");
  revalidatePath(`/${ws}/leads/${leadId}`);
  revalidatePath(`/${ws}/leads`, "layout");
}

const toDay = (s: string | null, tz: string) => {
  const d = s ? parseDateText(s) : null;
  return d ? zonedMidnight(d, tz) : null;
};

/**
 * New order HO-<year>-<n>, from an accepted quote or straight from the lead.
 * Freezes today's USD→PKR rate on the order and moves the lead to Order.
 */
export async function createOrder(ws: string, leadId: string, input: OrderCreateInput): Promise<ActionResult<{ id: string; number: string }>> {
  const { workspace, user } = await requireWorkspace(ws);
  const parsed = orderCreateSchema.safeParse(input);
  if (!parsed.success) return fail("Check the order.", z.flattenError(parsed.error).fieldErrors);
  const lead = await db.lead.findFirst({ where: { id: leadId, workspaceId: workspace.id } });
  if (!lead) return fail("Lead not found.");
  const { items, quoteId, dueDate, notes } = parsed.data;

  if (quoteId) {
    const quote = await db.quote.findFirst({ where: { id: quoteId, leadId: lead.id }, select: { status: true } });
    if (!quote) return fail("Quote not found.");
    if (quote.status !== "ACCEPTED") return fail("Only an accepted quote can become an order. Mark the quote Accepted first.");
  }

  // Supplier of the order: the supplier of the linked products, when they share one.
  const productIds = [...new Set(items.map((i) => i.supplierProductId).filter((v): v is string => Boolean(v)))];
  const products = productIds.length ? await db.supplierProduct.findMany({ where: { id: { in: productIds } }, select: { id: true, supplierId: true } }) : [];
  if (products.length !== productIds.length) return fail("A supplier product on this order no longer exists.");
  const supplierIds = [...new Set(products.map((p) => p.supplierId))];
  const supplierId = parsed.data.supplierId ?? (supplierIds.length === 1 ? supplierIds[0]! : null);

  const settings = await getSettings();
  const tz = settings.businessTimezone;
  const order = await db.$transaction(async (tx) => {
    const number = await nextDocNumber(tx, "HO", tz);
    const created = await tx.order.create({
      data: {
        number,
        leadId: lead.id,
        quoteId: quoteId ?? null,
        supplierId,
        items: items.map((i) => ({ product: i.product, qty: i.qty, unitPriceUsd: i.unitPriceUsd, supplierProductId: i.supplierProductId, supplierCostPkr: i.supplierCostPkr })),
        usdToPkrRate: settings.usdToPkrRate,
        totalUsd: itemsTotal(items),
        dueDate: toDay(dueDate, tz),
        notes,
      },
    });
    await tx.activity.create({
      data: { leadId: lead.id, type: "NOTE", content: `Order ${number} created · $${itemsTotal(items).toFixed(2)}`, metadata: { orderId: created.id }, createdByEmail: user.actor },
    });
    await advanceLeadStatus(tx, lead, "ORDER", { actor: user.actor, via: "order" });
    return created;
  });
  revalidate(ws, lead.id, order.id);
  return ok({ id: order.id, number: order.number });
}

/**
 * Status, shipping, payments and notes. Items and the frozen rate don't change.
 * There is no delete: an order can only be Cancelled.
 */
export async function updateOrder(ws: string, id: string, input: OrderUpdateInput): Promise<ActionResult> {
  const { workspace } = await requireWorkspace(ws);
  const parsed = orderUpdateSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", z.flattenError(parsed.error).fieldErrors);
  const order = await db.order.findFirst({ where: { id, lead: { workspaceId: workspace.id } } });
  if (!order) return fail("Order not found.");
  const d = parsed.data;
  if (round2(d.advancePaidUsd + d.balancePaidUsd) > Number(order.totalUsd) + 0.005) {
    return fail("Payments are more than the order total.", { balancePaidUsd: ["Advance + balance can't exceed the total"] });
  }
  const tz = (await getSettings()).businessTimezone;
  const now = new Date();
  const reached = (s: typeof d.status) => d.status === s || (d.status === "DELIVERED" && s === "SHIPPED");

  await db.order.update({
    where: { id },
    data: {
      status: d.status,
      courier: d.courier,
      trackingNumber: d.trackingNumber,
      dueDate: toDay(d.dueDate, tz),
      advancePaidUsd: d.advancePaidUsd,
      advancePaidAt: d.advancePaidUsd > 0 ? (toDay(d.advancePaidAt, tz) ?? order.advancePaidAt ?? now) : null,
      balancePaidUsd: d.balancePaidUsd,
      balancePaidAt: d.balancePaidUsd > 0 ? (toDay(d.balancePaidAt, tz) ?? order.balancePaidAt ?? now) : null,
      notes: d.notes,
      // First time it reaches Shipped / Delivered.
      shippedAt: reached("SHIPPED") ? (order.shippedAt ?? now) : order.shippedAt,
      deliveredAt: reached("DELIVERED") ? (order.deliveredAt ?? now) : order.deliveredAt,
    },
  });
  revalidate(ws, order.leadId, id);
  return ok(undefined);
}
