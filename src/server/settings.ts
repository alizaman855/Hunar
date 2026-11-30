import "server-only";
import { cache } from "react";
import { db } from "@/server/db";

/**
 * The singleton Settings row (created with defaults if the seed hasn't run).
 * A plain read first: upsert costs a transaction (5 round trips) on every request.
 */
export const getSettings = cache(
  async () =>
    (await db.settings.findUnique({ where: { id: 1 } })) ??
    db.settings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} }),
);

export async function getBusinessTimezone(): Promise<string> {
  return (await getSettings()).businessTimezone;
}
