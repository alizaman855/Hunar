import { handleCron } from "@/server/cron/run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handler(req: Request) {
  return handleCron(req, "run-sequences", async () => {
    // Implemented in phase 4.
    return { skipped: "not implemented yet" };
  });
}

export { handler as GET, handler as POST };
