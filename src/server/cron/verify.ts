import "server-only";
import { timingSafeEqual } from "node:crypto";
import { Receiver } from "@upstash/qstash";
import { env } from "@/server/env";

export type CronAuthResult = { ok: true; via: "qstash" | "bearer" } | { ok: false; reason: string };

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/**
 * Accepts a request when either:
 *  • it carries a valid `Upstash-Signature` (QStash schedules), or
 *  • it carries `Authorization: Bearer <CRON_SECRET>` (manual runs, local dev).
 * `body` must be the raw request body: QStash signs it.
 */
export async function verifyCronRequest(req: Request, body: string): Promise<CronAuthResult> {
  const e = env();

  const signature = req.headers.get("upstash-signature");
  if (signature && e.QSTASH_CURRENT_SIGNING_KEY && e.QSTASH_NEXT_SIGNING_KEY) {
    const receiver = new Receiver({
      currentSigningKey: e.QSTASH_CURRENT_SIGNING_KEY,
      nextSigningKey: e.QSTASH_NEXT_SIGNING_KEY,
    });
    // QStash signs the destination URL it called (APP_URL + path).
    const url = new URL(new URL(req.url).pathname, e.APP_URL).toString();
    const valid = await receiver.verify({ signature, body, url }).catch(() => false);
    if (valid) return { ok: true, via: "qstash" };
    return { ok: false, reason: "invalid QStash signature" };
  }

  const authHeader = req.headers.get("authorization");
  if (authHeader && e.CRON_SECRET && safeEqual(authHeader, `Bearer ${e.CRON_SECRET}`)) {
    return { ok: true, via: "bearer" };
  }

  return { ok: false, reason: "missing or invalid credentials" };
}
