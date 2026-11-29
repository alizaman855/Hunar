import { handleCron } from "@/server/cron/run";
import { db } from "@/server/db";
import { dispatchDueEmails } from "@/features/email/send";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Sends queued emails whose time has come: sequence steps (spaced 2–6 min apart)
 * and one-off emails left behind after the Undo window (tab closed, reload).
 */
async function handler(req: Request) {
  return handleCron(req, "send-queue", async ({ dryRun }) => {
    if (dryRun) {
      const due = await db.emailMessage.findMany({
        where: { status: "QUEUED", direction: "OUT", scheduledFor: { lte: new Date() } },
        select: { toEmail: true, subject: true, scheduledFor: true },
        orderBy: { scheduledFor: "asc" },
        take: 20,
      });
      return { due: due.length, wouldSend: due.map((d) => `${d.subject} → ${d.toEmail}`) };
    }
    return dispatchDueEmails();
  });
}

export { handler as GET, handler as POST };
