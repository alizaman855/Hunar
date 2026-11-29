import "server-only";
import type { LeadStatus, Prisma } from "@prisma/client";
import { calendarDateIn } from "@/lib/dates";
import { applyStatusChange } from "@/features/leads/status";

type Tx = Prisma.TransactionClient;

/**
 * Next document number, e.g. Q-2026-0001 / HO-2026-0001. One atomic
 * INSERT … ON CONFLICT … RETURNING, so concurrent creates never share a number.
 * The year is the business-timezone year; numbering restarts each year.
 */
export async function nextDocNumber(tx: Tx, key: "Q" | "HO", tz: string, now: Date = new Date()): Promise<string> {
  const year = calendarDateIn(now, tz).y;
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO "Counter" ("key", "year", "value") VALUES (${key}, ${year}, 1)
    ON CONFLICT ("key", "year") DO UPDATE SET "value" = "Counter"."value" + 1
    RETURNING "value"`;
  return `${key}-${year}-${String(rows[0]!.value).padStart(4, "0")}`;
}

/** Pipeline order. LOST counts as lowest, so quoting or ordering a lost lead revives it. */
const RANK: Record<LeadStatus, number> = { LOST: -1, NOT_CONTACTED: 0, MESSAGED: 1, REPLIED: 2, QUOTED: 3, SAMPLE_SENT: 4, ORDER: 5 };

/** Moves the lead forward to `to`; never moves it backwards (an ORDER lead stays ORDER when quoted again). */
export async function advanceLeadStatus(
  tx: Tx,
  lead: { id: string; status: LeadStatus; firstContactAt: Date | null; nextFollowUpAt: Date | null },
  to: LeadStatus,
  opts: { actor: string; via: string; now?: Date },
): Promise<boolean> {
  if (RANK[lead.status] >= RANK[to]) return false;
  return applyStatusChange(tx, lead, to, { userEmail: opts.actor, via: opts.via, now: opts.now });
}

/** Decimal → number for Client Components. */
export const num = (d: Prisma.Decimal | number | null | undefined): number => (d === null || d === undefined ? 0 : Number(d));
export const numOrNull = (d: Prisma.Decimal | number | null | undefined): number | null => (d === null || d === undefined ? null : Number(d));
