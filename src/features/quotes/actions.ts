"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { QuoteStatus } from "@prisma/client";
import { fail, ok, type ActionResult } from "@/lib/action";
import { parseDateText, zonedMidnight } from "@/lib/dates";
import { db } from "@/server/db";
import { requireWorkspace } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { itemsTotal } from "@/features/sales/money";
import { QUOTE_STATUSES, quoteSchema, type QuoteInput } from "@/features/sales/schemas";
import { nextDocNumber } from "@/features/sales/server";
import { markQuoteSent } from "@/features/quotes/server";

function revalidate(ws: string, leadId: string, quoteId?: string) {
  revalidatePath(`/${ws}/quotes`);
  if (quoteId) revalidatePath(`/${ws}/quotes/${quoteId}`);
  revalidatePath(`/${ws}/leads/${leadId}`);
  revalidatePath(`/${ws}/leads`, "layout");
}

async function quoteData(input: QuoteInput) {
  const parsed = quoteSchema.safeParse(input);
  if (!parsed.success) return { error: fail("Check the quote.", z.flattenError(parsed.error).fieldErrors) };
  const { items, terms, validUntil } = parsed.data;
  const tz = await getBusinessTimezone();
  const valid = validUntil ? parseDateText(validUntil) : null;
  return {
    data: {
      items: items.map((i) => ({ product: i.product, description: i.description, qty: i.qty, unitPriceUsd: i.unitPriceUsd })),
      totalUsd: itemsTotal(items),
      terms,
      validUntil: valid ? zonedMidnight(valid, tz) : null,
    },
  };
}

/** New Draft quote numbered Q-<year>-<n>. */
export async function createQuote(ws: string, leadId: string, input: QuoteInput): Promise<ActionResult<{ id: string; number: string }>> {
  const { workspace } = await requireWorkspace(ws);
  const lead = await db.lead.findFirst({ where: { id: leadId, workspaceId: workspace.id }, select: { id: true } });
  if (!lead) return fail("Lead not found.");
  const res = await quoteData(input);
  if ("error" in res) return res.error!;
  const tz = await getBusinessTimezone();
  const quote = await db.$transaction(async (tx) => {
    const number = await nextDocNumber(tx, "Q", tz);
    return tx.quote.create({ data: { ...res.data, number, leadId: lead.id } });
  });
  revalidate(ws, lead.id, quote.id);
  return ok({ id: quote.id, number: quote.number });
}

/** Only drafts can be edited: a sent quote is what the customer has. */
export async function updateQuote(ws: string, id: string, input: QuoteInput): Promise<ActionResult> {
  const { workspace } = await requireWorkspace(ws);
  const quote = await db.quote.findFirst({ where: { id, lead: { workspaceId: workspace.id } }, select: { id: true, leadId: true, status: true } });
  if (!quote) return fail("Quote not found.");
  if (quote.status !== "DRAFT") return fail("Only draft quotes can be edited. Create a new quote instead.");
  const res = await quoteData(input);
  if ("error" in res) return res.error!;
  const { count } = await db.quote.updateMany({ where: { id, status: "DRAFT" }, data: res.data });
  if (!count) return fail("This quote was just sent and can't be edited any more.");
  revalidate(ws, quote.leadId, id);
  return ok(undefined);
}

export async function setQuoteStatus(ws: string, id: string, status: QuoteStatus): Promise<ActionResult> {
  const { workspace, user } = await requireWorkspace(ws);
  if (!(QUOTE_STATUSES as readonly string[]).includes(status)) return fail("Invalid status.");
  const quote = await db.quote.findFirst({ where: { id, lead: { workspaceId: workspace.id } }, select: { id: true, leadId: true, status: true } });
  if (!quote) return fail("Quote not found.");
  if (quote.status === status) return ok(undefined);
  if (status === "DRAFT") return fail("A quote can't go back to Draft once it has been sent.");

  await db.$transaction(async (tx) => {
    // Accepted/Rejected straight from Draft means it was sent outside the CRM.
    if (quote.status === "DRAFT") await markQuoteSent(tx, id, { actor: user.actor, via: "manual" });
    await tx.quote.update({ where: { id }, data: { status } });
  });
  revalidate(ws, quote.leadId, id);
  return ok(undefined);
}
