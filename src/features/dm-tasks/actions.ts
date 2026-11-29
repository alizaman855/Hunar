"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { fail, ok, type ActionResult } from "@/lib/action";
import { addDays, parseDateText, zonedMidnight } from "@/lib/dates";
import { db } from "@/server/db";
import { getWorkspaceContext, requireWorkspace } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { advanceAfterSend } from "@/server/outreach/sequence-timing";
import { FIRST_FOLLOW_UP_DAYS } from "@/features/leads/constants";
import { applyStatusChange } from "@/features/leads/status";

function revalidate(ws: string, leadId?: string, leadWs?: string) {
  revalidatePath(`/${ws}/outreach/dm-tasks`);
  revalidatePath(`/all/outreach/dm-tasks`);
  if (leadId && leadWs) revalidatePath(`/${leadWs}/leads/${leadId}`);
}

/** Workspaces the `[ws]` segment covers ("all" = every workspace). */
async function scope(ws: string) {
  const ctx = await getWorkspaceContext(ws);
  return { ctx, ids: ctx.workspace ? [ctx.workspace.id] : ctx.workspaces.map((w) => w.id) };
}

const messageSchema = z.string().trim().max(2_000).optional();

/**
 * "Mark as sent": logs DM_SENT, NOT_CONTACTED → MESSAGED, follow-up in 3 days, and
 * moves the task's sequence on to its next step (timed from now). The PENDING → SENT
 * claim is atomic, so a double click logs one DM.
 */
export async function markDmSent(ws: string, taskId: string, message?: string): Promise<ActionResult> {
  const { ctx, ids } = await scope(ws);
  const text = messageSchema.safeParse(message);
  if (!text.success) return fail("Message is too long.");
  const result = await finishTask(ids, taskId, "SENT", text.data || null, ctx.user.actor);
  if (!result.ok) return result;
  revalidate(ws, result.data.leadId, result.data.slug);
  return ok(undefined);
}

/** "Skip": no DM is logged; a sequence moves on to its next step. */
export async function skipDmTask(ws: string, taskId: string): Promise<ActionResult> {
  const { ctx, ids } = await scope(ws);
  const result = await finishTask(ids, taskId, "SKIPPED", null, ctx.user.actor);
  if (!result.ok) return result;
  revalidate(ws, result.data.leadId, result.data.slug);
  return ok(undefined);
}

async function finishTask(
  workspaceIds: string[],
  taskId: string,
  to: "SENT" | "SKIPPED",
  message: string | null,
  actor: string,
): Promise<ActionResult<{ leadId: string; slug: string }>> {
  const task = await db.dmTask.findFirst({
    where: { id: taskId, workspaceId: { in: workspaceIds } },
    include: {
      workspace: { select: { slug: true } },
      lead: true,
      enrollment: { include: { sequence: { include: { steps: { orderBy: { order: "asc" }, select: { id: true, order: true, delayDays: true } } } } } },
    },
  });
  if (!task) return fail("DM task not found.");
  const now = new Date();

  const done = await db.$transaction(async (tx) => {
    const claimed = await tx.dmTask.updateMany({
      where: { id: task.id, status: "PENDING" },
      data: { status: to, sentAt: to === "SENT" ? now : null, ...(message ? { message } : {}) },
    });
    if (!claimed.count) return false;

    if (to === "SENT") {
      const lead = task.lead;
      await tx.activity.create({
        data: { leadId: lead.id, type: "DM_SENT", content: message ?? task.message, metadata: { dmTaskId: task.id }, createdByEmail: actor },
      });
      await tx.lead.update({
        where: { id: lead.id },
        data: { lastContactAt: now, firstContactAt: lead.firstContactAt ?? now, ...(lead.primaryChannel ? {} : { primaryChannel: "INSTAGRAM_DM" as const }) },
      });
      if (lead.status === "NOT_CONTACTED") {
        await applyStatusChange(tx, { ...lead, firstContactAt: lead.firstContactAt ?? now }, "MESSAGED", { userEmail: actor, via: "dm", now });
      }
      await tx.lead.update({ where: { id: lead.id }, data: { nextFollowUpAt: addDays(now, FIRST_FOLLOW_UP_DAYS) } });
    }

    // Advance the sequence only if it's still waiting on this very step.
    const e = task.enrollment;
    const current = e?.sequence.steps[e.currentStep];
    if (e && current && current.id === task.sequenceStepId && (e.status === "ACTIVE" || e.status === "PAUSED")) {
      const next = advanceAfterSend(e, e.sequence.steps, now);
      await tx.sequenceEnrollment.update({
        where: { id: e.id },
        data: {
          currentStep: next.currentStep,
          lastStepAt: next.lastStepAt,
          ...(e.status === "ACTIVE"
            ? { status: next.status, nextRunAt: next.nextRunAt, completedAt: next.status === "COMPLETED" ? next.completedAt : null }
            : {}),
        },
      });
    }
    return true;
  });
  if (!done) return fail("This task was already handled.");
  return ok({ leadId: task.leadId, slug: task.workspace.slug });
}

const createSchema = z.object({
  message: z.string().trim().max(2_000),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

/** "Add DM task" on the lead page. Due today unless a date is given. */
export async function createDmTask(ws: string, leadId: string, input: z.infer<typeof createSchema>): Promise<ActionResult> {
  const { workspace } = await requireWorkspace(ws);
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return fail("Check the message and date.");
  const lead = await db.lead.findFirst({ where: { id: leadId, workspaceId: workspace.id }, select: { id: true } });
  if (!lead) return fail("Lead not found.");

  let dueAt = new Date();
  if (parsed.data.dueDate) {
    const date = parseDateText(parsed.data.dueDate);
    if (!date) return fail("Invalid date.");
    const midnight = zonedMidnight(date, await getBusinessTimezone());
    if (midnight > dueAt) dueAt = midnight;
  }
  await db.dmTask.create({ data: { workspaceId: workspace.id, leadId: lead.id, dueAt, message: parsed.data.message || null } });
  revalidate(ws, lead.id, ws);
  return ok(undefined);
}

// ── DM templates ──

const templateSchema = z.object({
  name: z.string().trim().min(1, "Give the template a name").max(100),
  body: z.string().trim().min(1, "Write the message").max(2_000),
});
export type DmTemplateInput = z.infer<typeof templateSchema>;

const duplicateName = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

export async function saveDmTemplate(ws: string, id: string | null, input: DmTemplateInput): Promise<ActionResult> {
  const { workspace } = await requireWorkspace(ws);
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", z.flattenError(parsed.error).fieldErrors);
  try {
    if (id) {
      const { count } = await db.dmTemplate.updateMany({ where: { id, workspaceId: workspace.id }, data: parsed.data });
      if (!count) return fail("Template not found.");
    } else {
      await db.dmTemplate.create({ data: { ...parsed.data, workspaceId: workspace.id } });
    }
  } catch (e) {
    if (duplicateName(e)) return fail("A DM template with this name already exists.", { name: ["Name already used"] });
    throw e;
  }
  revalidatePath(`/${ws}/outreach/dm-templates`);
  return ok(undefined);
}

export async function deleteDmTemplate(ws: string, id: string): Promise<ActionResult> {
  const { workspace } = await requireWorkspace(ws);
  const { count } = await db.dmTemplate.deleteMany({ where: { id, workspaceId: workspace.id } });
  if (!count) return fail("Template not found.");
  revalidatePath(`/${ws}/outreach/dm-templates`);
  return ok(undefined);
}
