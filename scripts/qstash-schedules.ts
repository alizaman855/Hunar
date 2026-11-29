/**
 * Creates or updates the QStash schedules that drive /api/cron/*.
 * Idempotent: fixed scheduleIds mean re-running overwrites instead of duplicating.
 *
 *   npm run qstash:schedules            # create/update
 *   npm run qstash:schedules -- --list  # show current schedules
 *
 * Needs QSTASH_TOKEN and APP_URL (your public Vercel URL, not localhost).
 */
import { Client } from "@upstash/qstash";

const SCHEDULES = [
  { id: "hunar-send-queue", path: "/api/cron/send-queue", cron: "*/2 * * * *" },
  { id: "hunar-run-sequences", path: "/api/cron/run-sequences", cron: "*/15 * * * *" },
  { id: "hunar-poll-inbox", path: "/api/cron/poll-inbox", cron: "*/5 * * * *" },
] as const;

async function main() {
  const token = process.env.QSTASH_TOKEN;
  const appUrl = process.env.APP_URL;
  if (!token) throw new Error("QSTASH_TOKEN is not set");

  const client = new Client({ token });

  if (process.argv.includes("--list")) {
    const schedules = await client.schedules.list();
    for (const s of schedules) console.log(`${s.scheduleId}  ${s.cron}  → ${s.destination}`);
    return;
  }

  if (!appUrl || appUrl.includes("localhost")) {
    throw new Error("APP_URL must be your public deployment URL (QStash can't reach localhost)");
  }

  for (const s of SCHEDULES) {
    const destination = new URL(s.path, appUrl).toString();
    await client.schedules.create({
      scheduleId: s.id,
      destination,
      cron: s.cron,
      method: "POST",
      retries: 2,
    });
    console.log(`✓ ${s.id}  ${s.cron}  → ${destination}`);
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
