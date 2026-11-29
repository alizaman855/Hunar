import { handleCron } from "@/server/cron/run";
import { env } from "@/server/env";
import { createImapSource } from "@/server/inbox/source";
import { pollInbox } from "@/server/inbox/process";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Reads new Gmail inbox mail (read-only) and records replies, opt-outs and bounces. */
async function handler(req: Request) {
  return handleCron(req, "poll-inbox", async ({ dryRun }) => {
    const { SMTP_USER, SMTP_PASS } = env();
    if (!SMTP_USER || !SMTP_PASS) return { skipped: "SMTP_USER / SMTP_PASS not set" };
    return pollInbox(createImapSource({ user: SMTP_USER, pass: SMTP_PASS }), { dryRun });
  });
}

export { handler as GET, handler as POST };
