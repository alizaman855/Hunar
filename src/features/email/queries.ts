import "server-only";
import type { EmailStatus, Prisma } from "@prisma/client";
import { db } from "@/server/db";

export const LOG_STATUSES = ["QUEUED", "SENDING", "SENT", "FAILED", "BOUNCED"] as const satisfies readonly EmailStatus[];

export type EmailLogFilters = { workspaceIds: string[]; status?: EmailStatus; kind?: "outreach" | "test" };

/** Most recent outgoing emails for the log (200 max). */
export async function listEmailLog({ workspaceIds, status, kind }: EmailLogFilters) {
  const where: Prisma.EmailMessageWhereInput = {
    direction: "OUT",
    workspaceId: { in: workspaceIds },
    ...(status ? { status } : {}),
    ...(kind === "test" ? { isTest: true } : kind === "outreach" ? { isTest: false } : {}),
  };
  const rows = await db.emailMessage.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      status: true,
      isTest: true,
      subject: true,
      bodyText: true,
      bodyHtml: true,
      fromName: true,
      fromEmail: true,
      toEmail: true,
      error: true,
      messageId: true,
      createdAt: true,
      scheduledFor: true,
      sentAt: true,
      attempts: true,
      workspace: { select: { slug: true, handle: true, color: true } },
      lead: { select: { id: true, businessName: true } },
      template: { select: { name: true } },
    },
  });
  return rows;
}
export type EmailLogRow = Awaited<ReturnType<typeof listEmailLog>>[number];
