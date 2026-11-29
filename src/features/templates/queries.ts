import "server-only";
import { notFound } from "next/navigation";
import { db } from "@/server/db";

export async function listTemplates(workspaceId: string, archived: boolean) {
  const rows = await db.emailTemplate.findMany({
    where: { workspaceId, archived },
    orderBy: [{ category: "asc" }, { name: "asc" }],
    include: { _count: { select: { steps: true, emails: true } } },
  });
  return rows;
}

export async function countTemplates(workspaceId: string) {
  const [active, archived] = await Promise.all([
    db.emailTemplate.count({ where: { workspaceId, archived: false } }),
    db.emailTemplate.count({ where: { workspaceId, archived: true } }),
  ]);
  return { active, archived };
}

export async function getTemplate(workspaceId: string, id: string) {
  const t = await db.emailTemplate.findFirst({
    where: { id, workspaceId },
    include: { _count: { select: { steps: true } } },
  });
  if (!t) notFound();
  return t;
}

/** Leads offered in the preview dropdown (most recently updated first). */
export async function listPreviewLeads(workspaceId: string) {
  return db.lead.findMany({
    where: { workspaceId },
    select: { id: true, businessName: true, contactPerson: true, productInterest: true, personalLine: true, email: true },
    orderBy: { updatedAt: "desc" },
    take: 500,
  });
}
export type PreviewLead = Awaited<ReturnType<typeof listPreviewLeads>>[number];
