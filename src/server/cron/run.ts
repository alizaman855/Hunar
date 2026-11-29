import "server-only";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { db } from "@/server/db";
import { getSettings } from "@/server/settings";
import { verifyCronRequest } from "@/server/cron/verify";

export type CronJobName = "send-queue" | "run-sequences" | "poll-inbox";
export type CronSummary = Record<string, unknown>;

export type CronContext = { dryRun: boolean };

/**
 * Shared wrapper for /api/cron/* routes: authenticates, records a CronRun row,
 * and turns thrown errors into a 500 that QStash will retry.
 */
export async function handleCron(req: Request, job: CronJobName, fn: (ctx: CronContext) => Promise<CronSummary>) {
  const body = await req.text();
  const authResult = await verifyCronRequest(req, body);
  if (!authResult.ok) {
    return NextResponse.json({ error: "Unauthorized", reason: authResult.reason }, { status: 401 });
  }

  // Dry run (?dryRun=1, or the switch on the Settings page) plans/matches and reports, but sends
  // and changes nothing (only this log row is written).
  const dryRun = ["1", "true"].includes(new URL(req.url).searchParams.get("dryRun") ?? "") || (await getSettings()).dryRun;
  const run = await db.cronRun.create({ data: { job } });
  try {
    const summary = await fn({ dryRun });
    await db.cronRun.update({
      where: { id: run.id },
      data: { finishedAt: new Date(), ok: true, summary: summary as Prisma.InputJsonObject },
    });
    return NextResponse.json({ ok: true, job, via: authResult.via, dryRun, ...summary });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db.cronRun.update({
      where: { id: run.id },
      data: { finishedAt: new Date(), ok: false, summary: { error: message } },
    });
    console.error(`[cron:${job}]`, error);
    return NextResponse.json({ ok: false, job, error: message }, { status: 500 });
  }
}
