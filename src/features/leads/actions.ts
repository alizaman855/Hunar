"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { LeadStatus } from "@prisma/client";
import { addDays } from "@/lib/dates";
import { fail, ok, type ActionResult } from "@/lib/action";
import { db } from "@/server/db";
import { requireWorkspace } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { FIRST_FOLLOW_UP_DAYS, LEAD_STATUSES } from "@/features/leads/constants";
import { findDuplicates, suppressionLookup, type DuplicateMatch } from "@/features/leads/dedupe";
import { leadsToCsv } from "@/features/leads/export";
import { toLeadData } from "@/features/leads/fields";
import {
  idsSchema,
  leadCreateSchema,
  leadPatchSchema,
  logActivitySchema,
  tagSchema,
  type LeadCreateInput,
  type LeadPatchInput,
} from "@/features/leads/schemas";
import { applyStatusChange } from "@/features/leads/status";
import { initialNextRunAt } from "@/server/outreach/sequence-timing";

function revalidateLeads(slug: string, leadId?: string) {
  revalidatePath(`/${slug}/leads`, "layout");
  revalidatePath(`/${slug}/dashboard`);
  revalidatePath(`/all/dashboard`);
  if (leadId) revalidatePath(`/${slug}/leads/${leadId}`);
}

const statusSchema = z.enum(LEAD_STATUSES);

// ───────────────────────────── Create ─────────────────────────────

export type CreateLeadResult = { id: string } | { duplicates: DuplicateMatch[] };

/** Creates a lead. Returns possible duplicates instead unless `force` is set. */
export async function createLead(
  ws: string,
  input: LeadCreateInput,
  opts: { force?: boolean } = {},
): Promise<ActionResult<CreateLeadResult>> {
  const { user, workspace } = await requireWorkspace(ws);
  const parsed = leadCreateSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", z.flattenError(parsed.error).fieldErrors);

  const { status = "NOT_CONTACTED", ...rest } = parsed.data;
  const { data, errors } = toLeadData(rest, { tz: await getBusinessTimezone() });
  if (Object.keys(errors).length) return fail("Check the highlighted fields.", errors);

  const keys = {
    email: data.email as string | null | undefined,
    instagram: data.instagram as string | null | undefined,
    websiteDomain: data.websiteDomain as string | null | undefined,
  };
  if (!opts.force) {
    const duplicates = await findDuplicates(keys);
    if (duplicates.length) return ok({ duplicates });
  }
  const suppressed = (await suppressionLookup([keys]))(keys);

  const lead = await db.$transaction(async (tx) => {
    const created = await tx.lead.create({
      data: {
        ...(data as Record<string, unknown>),
        businessName: parsed.data.businessName,
        workspaceId: workspace.id,
        status: "NOT_CONTACTED",
        doNotContact: Boolean(data.doNotContact) || Boolean(suppressed),
      },
    });
    if (status !== "NOT_CONTACTED") {
      await applyStatusChange(tx, created, status, { userEmail: user.actor, via: "create" });
    }
    if (suppressed) {
      await tx.activity.create({
        data: {
          leadId: created.id,
          type: "NOTE",
          content: `On the suppression list (${suppressed.reason.toLowerCase()}: ${suppressed.value}) — marked Do not contact`,
          createdByEmail: user.actor,
        },
      });
    }
    return created;
  });

  revalidateLeads(ws);
  return ok({ id: lead.id });
}

// ───────────────────────────── Update ─────────────────────────────

/**
 * Inline edit of one or more fields. Status goes through applyStatusChange.
 * Returns duplicates found for changed identifiers as a non-blocking warning.
 */
export async function updateLead(
  ws: string,
  leadId: string,
  patch: LeadPatchInput,
): Promise<ActionResult<{ duplicates: DuplicateMatch[] }>> {
  const { user, workspace } = await requireWorkspace(ws);
  const parsed = leadPatchSchema.safeParse(patch);
  if (!parsed.success) return fail("Invalid value.", z.flattenError(parsed.error).fieldErrors);

  const lead = await db.lead.findFirst({ where: { id: leadId, workspaceId: workspace.id } });
  if (!lead) return fail("Lead not found.");

  const { status, ...fields } = parsed.data;
  const { data, errors } = toLeadData(fields, { tz: await getBusinessTimezone(), existingCountry: lead.country });
  if (Object.keys(errors).length) return fail(Object.values(errors)[0]?.[0] ?? "Invalid value.", errors);

  await db.$transaction(async (tx) => {
    if (Object.keys(data).length) await tx.lead.update({ where: { id: lead.id }, data });
    if (status) {
      await applyStatusChange(tx, lead, status, {
        userEmail: user.actor,
        via: "edit",
        lostReason: fields.lostReason,
      });
    }
  });

  const changedIdentity = ["email", "instagram", "websiteDomain"].some((k) => k in data);
  const duplicates = changedIdentity
    ? await findDuplicates(
        {
          email: (data.email as string | null | undefined) ?? lead.email,
          instagram: (data.instagram as string | null | undefined) ?? lead.instagram,
          websiteDomain: (data.websiteDomain as string | null | undefined) ?? lead.websiteDomain,
        },
        lead.id,
      )
    : [];

  revalidateLeads(ws, lead.id);
  return ok({ duplicates });
}

/** Kanban / quick status change. */
export async function changeLeadStatus(
  ws: string,
  leadId: string,
  to: LeadStatus,
  lostReason?: string,
): Promise<ActionResult<{ changed: boolean }>> {
  const { user, workspace } = await requireWorkspace(ws);
  const status = statusSchema.safeParse(to);
  if (!status.success) return fail("Unknown status.");

  const lead = await db.lead.findFirst({ where: { id: leadId, workspaceId: workspace.id } });
  if (!lead) return fail("Lead not found.");

  const changed = await db.$transaction((tx) =>
    applyStatusChange(tx, lead, status.data, { userEmail: user.actor, via: "board", lostReason }),
  );
  revalidateLeads(ws, lead.id);
  return ok({ changed });
}

// ───────────────────────────── Activities ─────────────────────────────

/**
 * Logs a DM / WhatsApp / call / note. Contact activities update last contact,
 * move NOT_CONTACTED leads to MESSAGED, and reset the follow-up to +3 days while
 * the lead is still waiting for a reply.
 */
export async function logActivity(
  ws: string,
  leadId: string,
  input: z.infer<typeof logActivitySchema>,
): Promise<ActionResult> {
  const { user, workspace } = await requireWorkspace(ws);
  const parsed = logActivitySchema.safeParse(input);
  if (!parsed.success) return fail("Invalid activity.");
  const { type, content } = parsed.data;
  if (type === "NOTE" && !content) return fail("Write a note first.");

  const lead = await db.lead.findFirst({ where: { id: leadId, workspaceId: workspace.id } });
  if (!lead) return fail("Lead not found.");

  await db.$transaction(async (tx) => {
    await tx.activity.create({
      data: { leadId: lead.id, type, content: content || null, createdByEmail: user.actor },
    });
    if (type === "NOTE") return;

    const now = new Date();
    await tx.lead.update({
      where: { id: lead.id },
      data: {
        lastContactAt: now,
        firstContactAt: lead.firstContactAt ?? now,
        ...(type === "DM_SENT" ? { primaryChannel: lead.primaryChannel ?? "INSTAGRAM_DM" } : {}),
        ...(type === "WHATSAPP" ? { primaryChannel: lead.primaryChannel ?? "WHATSAPP" } : {}),
      },
    });
    if (lead.status === "NOT_CONTACTED") {
      await applyStatusChange(tx, { ...lead, firstContactAt: now }, "MESSAGED", {
        userEmail: user.actor,
        via: `log:${type}`,
        now,
      });
    }
    if (lead.status === "NOT_CONTACTED" || lead.status === "MESSAGED") {
      await tx.lead.update({ where: { id: lead.id }, data: { nextFollowUpAt: addDays(now, FIRST_FOLLOW_UP_DAYS) } });
    }
  });

  revalidateLeads(ws, lead.id);
  return ok(undefined);
}

// ───────────────────────────── Bulk ─────────────────────────────

async function scopedIds(workspaceId: string, ids: unknown) {
  const parsed = idsSchema.safeParse(ids);
  if (!parsed.success) return null;
  const rows = await db.lead.findMany({ where: { id: { in: parsed.data }, workspaceId }, select: { id: true } });
  return rows.map((r) => r.id);
}

export async function bulkChangeStatus(ws: string, ids: string[], to: LeadStatus): Promise<ActionResult<{ changed: number }>> {
  const { user, workspace } = await requireWorkspace(ws);
  const status = statusSchema.safeParse(to);
  if (!status.success) return fail("Unknown status.");
  const scoped = await scopedIds(workspace.id, ids);
  if (!scoped?.length) return fail("Select at least one lead.");

  const leads = await db.lead.findMany({ where: { id: { in: scoped } } });
  let changed = 0;
  await db.$transaction(
    async (tx) => {
      for (const lead of leads) {
        if (await applyStatusChange(tx, lead, status.data, { userEmail: user.actor, via: "bulk" })) changed++;
      }
    },
    { timeout: 60_000 },
  );
  revalidateLeads(ws);
  return ok({ changed });
}

export async function bulkAddTag(ws: string, ids: string[], tag: string): Promise<ActionResult<{ updated: number }>> {
  const { workspace } = await requireWorkspace(ws);
  const parsedTag = tagSchema.safeParse(tag);
  if (!parsedTag.success) return fail(parsedTag.error.issues[0]?.message ?? "Invalid tag.");
  const scoped = await scopedIds(workspace.id, ids);
  if (!scoped?.length) return fail("Select at least one lead.");

  // Append only where missing (atomic, no read-modify-write race).
  const updated = await db.$executeRaw`
    UPDATE "Lead" SET tags = array_append(tags, ${parsedTag.data}), "updatedAt" = now()
    WHERE id = ANY(${scoped}) AND NOT (${parsedTag.data} = ANY(tags))`;
  revalidateLeads(ws);
  return ok({ updated });
}

export async function bulkDeleteLeads(
  ws: string,
  ids: string[],
): Promise<ActionResult<{ deleted: number; keptWithOrders: number }>> {
  const { workspace } = await requireWorkspace(ws);
  const scoped = await scopedIds(workspace.id, ids);
  if (!scoped?.length) return fail("Select at least one lead.");

  // Leads with orders are kept: orders are financial records.
  const withOrders = await db.lead.findMany({
    where: { id: { in: scoped }, orders: { some: {} } },
    select: { id: true },
  });
  const keep = new Set(withOrders.map((l) => l.id));
  const { count } = await db.lead.deleteMany({ where: { id: { in: scoped.filter((id) => !keep.has(id)) } } });

  revalidateLeads(ws);
  return ok({ deleted: count, keptWithOrders: keep.size });
}

/** Builds a CSV (tracker column layout) for the given leads, with full notes. */
export async function exportLeadsCsv(ws: string, ids: string[]): Promise<ActionResult<{ csv: string; fileName: string }>> {
  const { workspace } = await requireWorkspace(ws);
  const scoped = await scopedIds(workspace.id, ids);
  if (!scoped?.length) return fail("Nothing to export.");

  const leads = await db.lead.findMany({ where: { id: { in: scoped } }, orderBy: { businessName: "asc" } });
  const tz = await getBusinessTimezone();
  const csv = leadsToCsv(
    leads.map((l) => ({ ...l, quotedPriceUsd: l.quotedPriceUsd?.toNumber() ?? null })),
    tz,
  );
  const date = new Date().toISOString().slice(0, 10);
  return ok({ csv, fileName: `${workspace.handle}-leads-${date}.csv` });
}

export type EnrollResult = {
  enrolled: number;
  skipped: { doNotContact: number; noEmail: number; suppressed: number; alreadyActive: number };
};

/**
 * Enrolls leads in a sequence. Step 0 is due immediately; the sequence runner sends one
 * step per enrollment per run and times each later step from the previous actual send
 * (see sequence-timing.ts), so enrolling now can't cause a burst when the runner starts. Skips do-not-contact, suppressed, already-enrolled
 * leads, and leads without an email when the first step is an email.
 */
export async function bulkEnroll(ws: string, ids: string[], sequenceId: string): Promise<ActionResult<EnrollResult>> {
  const { workspace } = await requireWorkspace(ws);
  const scoped = await scopedIds(workspace.id, ids);
  if (!scoped?.length) return fail("Select at least one lead.");

  const sequence = await db.sequence.findFirst({
    where: { id: sequenceId, workspaceId: workspace.id, active: true },
    include: { steps: { orderBy: { order: "asc" }, take: 1 } },
  });
  const firstStep = sequence?.steps[0];
  if (!sequence || !firstStep) return fail("That sequence has no steps or isn't active.");

  const leads = await db.lead.findMany({
    where: { id: { in: scoped } },
    select: {
      id: true,
      email: true,
      websiteDomain: true,
      doNotContact: true,
      enrollments: { where: { status: "ACTIVE" }, select: { id: true } },
    },
  });
  const isSuppressed = await suppressionLookup(leads);

  const skipped = { doNotContact: 0, noEmail: 0, suppressed: 0, alreadyActive: 0 };
  const eligible: string[] = [];
  for (const lead of leads) {
    if (lead.doNotContact) skipped.doNotContact++;
    else if (lead.enrollments.length) skipped.alreadyActive++;
    else if (firstStep.channel === "EMAIL" && !lead.email) skipped.noEmail++;
    else if (firstStep.channel === "EMAIL" && isSuppressed(lead)) skipped.suppressed++;
    else eligible.push(lead.id);
  }

  const now = new Date();
  const { count } = await db.sequenceEnrollment.createMany({
    data: eligible.map((leadId) => ({
      leadId,
      sequenceId: sequence.id,
      currentStep: 0,
      status: "ACTIVE" as const,
      startedAt: now,
      // Step 0 is due on activation; later steps are timed from each actual send.
      nextRunAt: initialNextRunAt(now),
    })),
    skipDuplicates: true, // the one-active-per-lead index guards against races
  });
  skipped.alreadyActive += eligible.length - count;

  revalidateLeads(ws);
  return ok({ enrolled: count, skipped });
}
