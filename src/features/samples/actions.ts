"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/action";
import { parseDateText, zonedMidnight } from "@/lib/dates";
import { db } from "@/server/db";
import { requireWorkspace } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { formatPkr } from "@/features/sales/money";
import { sampleSchema, type SampleInput } from "@/features/sales/schemas";
import { advanceLeadStatus } from "@/features/sales/server";

function revalidate(ws: string, leadId: string) {
  revalidatePath(`/${ws}/samples`);
  revalidatePath(`/${ws}/leads/${leadId}`);
  revalidatePath(`/${ws}/leads`, "layout");
}

async function day(s: string): Promise<Date | null> {
  const d = parseDateText(s);
  return d ? zonedMidnight(d, await getBusinessTimezone()) : null;
}

/** "Mark sample sent": records the sample, logs SAMPLE_SENT, moves the lead to Sample sent. */
export async function createSample(ws: string, leadId: string, input: SampleInput): Promise<ActionResult> {
  const { workspace, user } = await requireWorkspace(ws);
  const parsed = sampleSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", z.flattenError(parsed.error).fieldErrors);
  const lead = await db.lead.findFirst({ where: { id: leadId, workspaceId: workspace.id } });
  if (!lead) return fail("Lead not found.");
  const { product, supplierId, costPkr, courier, trackingNumber } = parsed.data;
  if (supplierId && !(await db.supplier.findUnique({ where: { id: supplierId }, select: { id: true } }))) return fail("Supplier not found.");
  const sentAt = await day(parsed.data.sentAt);
  if (!sentAt) return fail("Invalid sent date.");

  await db.$transaction(async (tx) => {
    const sample = await tx.sample.create({
      data: { leadId: lead.id, supplierId, product, cost: costPkr, costCurrency: "PKR", courier, trackingNumber, sentAt },
    });
    await tx.activity.create({
      data: {
        leadId: lead.id,
        type: "SAMPLE_SENT",
        content: [product, courier && trackingNumber ? `${courier} ${trackingNumber}` : courier ?? trackingNumber, costPkr !== null ? formatPkr(costPkr) : null]
          .filter(Boolean)
          .join(" · "),
        metadata: { sampleId: sample.id },
        createdByEmail: user.actor,
      },
    });
    await advanceLeadStatus(tx, lead, "SAMPLE_SENT", { actor: user.actor, via: "sample" });
    await tx.lead.update({ where: { id: lead.id }, data: { lastContactAt: new Date() } });
  });
  revalidate(ws, lead.id);
  return ok(undefined);
}

const deliverySchema = z.object({
  deliveredAt: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal("")]),
  feedback: z.string().trim().max(5_000),
});

/** Delivery date (empty = still in transit) and the customer's feedback. */
export async function updateSampleDelivery(ws: string, id: string, input: z.infer<typeof deliverySchema>): Promise<ActionResult> {
  const { workspace } = await requireWorkspace(ws);
  const parsed = deliverySchema.safeParse(input);
  if (!parsed.success) return fail("Check the date and feedback.");
  const sample = await db.sample.findFirst({ where: { id, lead: { workspaceId: workspace.id } }, select: { id: true, leadId: true } });
  if (!sample) return fail("Sample not found.");
  const deliveredAt = parsed.data.deliveredAt ? await day(parsed.data.deliveredAt) : null;
  await db.sample.update({ where: { id }, data: { deliveredAt, feedback: parsed.data.feedback || null } });
  revalidate(ws, sample.leadId);
  return ok(undefined);
}
