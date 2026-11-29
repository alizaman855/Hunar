import { handleCron } from "@/server/cron/run";
import { runSequences } from "@/features/sequences/runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Advances due sequence enrollments by one step each (queues emails / creates DM tasks). */
async function handler(req: Request) {
  return handleCron(req, "run-sequences", ({ dryRun }) => runSequences({ dryRun }));
}

export { handler as GET, handler as POST };
