import "server-only";
import { db } from "@/server/db";
import { snippet } from "@/server/inbox/classify";

/** Replies from leads not yet marked handled in the CRM (Gmail read state is never touched). */
export async function unreadReplies(workspaceIds: string[], take = 8) {
  const where = { direction: "IN" as const, leadId: { not: null }, readAt: null, workspaceId: { in: workspaceIds } };
  const [rows, total] = await Promise.all([
    db.emailMessage.findMany({
      where,
      orderBy: { receivedAt: "desc" },
      take,
      select: {
        id: true,
        subject: true,
        bodyText: true,
        receivedAt: true,
        fromName: true,
        fromEmail: true,
        lead: { select: { id: true, businessName: true } },
        workspace: { select: { slug: true, handle: true } },
      },
    }),
    db.emailMessage.count({ where }),
  ]);
  return {
    total,
    items: rows.map((r) => ({
      id: r.id,
      subject: r.subject,
      snippet: snippet(r.bodyText, 140),
      receivedAt: r.receivedAt,
      from: r.fromName || r.fromEmail,
      leadId: r.lead?.id ?? "",
      businessName: r.lead?.businessName ?? "",
      wsSlug: r.workspace?.slug ?? "",
      wsHandle: r.workspace?.handle ?? "",
    })),
  };
}
export type UnreadReply = Awaited<ReturnType<typeof unreadReplies>>["items"][number];

export async function unassignedCount() {
  return db.emailMessage.count({ where: { direction: "IN", leadId: null, readAt: null } });
}

export async function listUnassigned(showDismissed: boolean) {
  return db.emailMessage.findMany({
    where: { direction: "IN", leadId: null, ...(showDismissed ? {} : { readAt: null }) },
    orderBy: { receivedAt: "desc" },
    take: 200,
    select: { id: true, fromEmail: true, fromName: true, subject: true, bodyText: true, receivedAt: true, readAt: true },
  });
}
export type UnassignedRow = Awaited<ReturnType<typeof listUnassigned>>[number];

/** Leads offered in "Link to lead" (all workspaces). */
export async function linkableLeads() {
  return db.lead.findMany({
    select: { id: true, businessName: true, email: true, contactPerson: true, workspace: { select: { id: true, slug: true, handle: true } } },
    orderBy: { updatedAt: "desc" },
    take: 2000,
  });
}
export type LinkableLead = Awaited<ReturnType<typeof linkableLeads>>[number];
