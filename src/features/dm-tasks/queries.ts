import "server-only";
import type { Workspace } from "@prisma/client";
import { db } from "@/server/db";
import { endOfTodayIn, startOfTodayIn } from "@/lib/dates";
import { getSettings } from "@/server/settings";
import { signatureFor, varsFor } from "@/features/email/send";

/** DMs logged today (DM tasks marked sent + "Log DM" on a lead), per workspace. */
export async function countDmsToday(workspaceIds: string[], tz: string): Promise<Record<string, number>> {
  const rows = await db.activity.findMany({
    where: { type: "DM_SENT", createdAt: { gte: startOfTodayIn(tz) }, lead: { workspaceId: { in: workspaceIds } } },
    select: { lead: { select: { workspaceId: true } } },
  });
  const counts: Record<string, number> = Object.fromEntries(workspaceIds.map((id) => [id, 0]));
  for (const r of rows) counts[r.lead.workspaceId] = (counts[r.lead.workspaceId] ?? 0) + 1;
  return counts;
}

/** Pending DM tasks due today or overdue, oldest first. */
export async function listDueDmTasks(workspaces: Workspace[], tz: string) {
  const settings = await getSettings();
  const byId = new Map(workspaces.map((w) => [w.id, w]));
  const tasks = await db.dmTask.findMany({
    where: { workspaceId: { in: [...byId.keys()] }, status: "PENDING", dueAt: { lte: endOfTodayIn(tz) } },
    orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
    take: 300,
    include: {
      lead: { select: { id: true, businessName: true, instagram: true, contactPerson: true, productInterest: true, personalLine: true, status: true } },
      enrollment: { select: { sequence: { select: { name: true } } } },
      sequenceStep: { select: { order: true } },
    },
  });
  return tasks.map((t) => {
    const ws = byId.get(t.workspaceId)!;
    return {
      id: t.id,
      dueAt: t.dueAt,
      message: t.message,
      workspace: { id: ws.id, slug: ws.slug, handle: ws.handle },
      lead: { id: t.lead.id, businessName: t.lead.businessName, instagram: t.lead.instagram, status: t.lead.status },
      sequence: t.enrollment ? `${t.enrollment.sequence.name} · step ${(t.sequenceStep?.order ?? 0) + 1}` : null,
      // For filling a DM template on the page.
      vars: varsFor(t.lead, signatureFor(ws, settings.signature)),
    };
  });
}
export type DueDmTask = Awaited<ReturnType<typeof listDueDmTasks>>[number];

export async function listDmTemplates(workspaceId: string) {
  return db.dmTemplate.findMany({ where: { workspaceId }, orderBy: { name: "asc" }, select: { id: true, name: true, body: true, workspaceId: true, updatedAt: true } });
}
export type DmTemplateRow = Awaited<ReturnType<typeof listDmTemplates>>[number];

export async function listDmTemplatesFor(workspaceIds: string[]) {
  return db.dmTemplate.findMany({ where: { workspaceId: { in: workspaceIds } }, orderBy: { name: "asc" }, select: { id: true, name: true, body: true, workspaceId: true } });
}
