import { handleCron } from "@/server/cron/run";
import { dispatchDueEmails } from "@/features/email/send";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Sends queued emails whose Undo window has passed. Normally the browser sends them
 * at the end of the countdown; this catches any left behind (tab closed, reload).
 * Sequence emails join this queue in phase 4.
 */
async function handler(req: Request) {
  return handleCron(req, "send-queue", () => dispatchDueEmails());
}

export { handler as GET, handler as POST };
