/**
 * Local scheduler: calls the cron routes on a timer, standing in for QStash (which
 * can't reach localhost). Uses CRON_SECRET; reads APP_URL (default localhost:3000).
 *
 *   npm run worker                 # real runs
 *   npm run worker -- --dry-run    # plan/match/report only — sends and changes nothing
 *   npm run start:all              # dev server + worker together
 */
const BASE = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
const SECRET = process.env.CRON_SECRET;
const DRY_RUN = process.argv.includes("--dry-run") || process.env.WORKER_DRY_RUN === "1";

const JOBS = [
  { name: "send-queue", everyMs: 2 * 60_000 },
  { name: "poll-inbox", everyMs: 5 * 60_000 },
  { name: "run-sequences", everyMs: 15 * 60_000 },
];

const time = () => new Date().toLocaleTimeString("en-GB", { hour12: false });
const log = (...args) => console.log(`[worker ${time()}]`, ...args);

if (!SECRET) {
  console.error("[worker] CRON_SECRET is not set in .env — can't call the cron routes.");
  process.exit(1);
}

async function waitForServer() {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(`${BASE}/login`, { redirect: "manual" });
      if (res.status < 500) return;
    } catch {
      /* not up yet */
    }
    if (i % 10 === 0) log(`waiting for ${BASE} …`);
    await new Promise((r) => setTimeout(r, 2_000));
  }
}

/** One-line summary of a job result. */
function describe(name, body) {
  if (!body.ok) return `FAILED: ${body.error ?? body.reason ?? "unknown error"}`;
  if (typeof body.skipped === "string") return `skipped (${body.skipped})`;
  if (name === "send-queue") {
    return DRY_RUN ? `would send ${body.due}${body.wouldSend?.length ? `: ${body.wouldSend.join("; ")}` : ""}` : `due ${body.due} · sent ${body.sent} · failed ${body.failed}`;
  }
  if (name === "run-sequences") {
    const parts = [`due ${body.due}`, `queued ${body.queued}`, `DM tasks ${body.dmTasks}`];
    if (body.waitingForWindow) parts.push(`outside window ${body.waitingForWindow}`);
    if (body.dailyLimitReached) parts.push("daily limit reached");
    if (body.stopped) parts.push(`stopped ${body.stopped}`);
    if (body.paused) parts.push(`paused ${body.paused}`);
    const lines = (body.plan ?? []).map((p) => `    ${p.lead} · step ${p.step} · ${p.action}: ${p.detail}${p.at ? ` @ ${new Date(p.at).toLocaleString("en-GB")}` : ""}`);
    return [parts.join(" · "), ...(DRY_RUN || body.queued || body.stopped || body.paused ? lines : [])].join("\n");
  }
  if (name === "poll-inbox") {
    const parts = [`fetched ${body.fetched}`, `replies ${body.replies}`];
    if (body.optOuts) parts.push(`opt-outs ${body.optOuts}`);
    if (body.bounces) parts.push(`bounces ${body.bounces}`);
    if (body.unassigned) parts.push(`unassigned ${body.unassigned}`);
    if (body.autoReplies) parts.push(`auto-replies ${body.autoReplies}`);
    const skipped = Object.entries(body.skipped ?? {}).map(([k, v]) => `${k} ${v}`);
    if (skipped.length) parts.push(`ignored: ${skipped.join(", ")}`);
    const lines = (body.details ?? []).map((d) => `    ${d.from ?? "?"} · ${d.subject} → ${d.outcome}`);
    return [parts.join(" · "), ...lines].join("\n");
  }
  return JSON.stringify(body);
}

const running = new Set();

async function run(job) {
  if (running.has(job.name)) return; // never overlap the same job
  running.add(job.name);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);
  try {
    const res = await fetch(`${BASE}/api/cron/${job.name}${DRY_RUN ? "?dryRun=1" : ""}`, {
      method: "POST",
      headers: { authorization: `Bearer ${SECRET}` },
      signal: controller.signal,
    });
    const body = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
    log(`${job.name}${DRY_RUN ? " (dry run)" : ""}: ${describe(job.name, body)}`);
  } catch (error) {
    log(`${job.name}: ${error.name === "AbortError" ? "timed out" : error.message}`);
  } finally {
    clearTimeout(timeout);
    running.delete(job.name);
  }
}

await waitForServer();
log(`started${DRY_RUN ? " in DRY-RUN mode (nothing is sent or changed)" : ""} → ${BASE}`);
for (const job of JOBS) {
  log(`${job.name} every ${job.everyMs / 60_000} min`);
  await run(job);
  setInterval(() => void run(job), job.everyMs);
}
