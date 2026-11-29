import "server-only";
import { cache } from "react";
import { db } from "@/server/db";

/** The singleton Settings row (created with defaults if the seed hasn't run). */
export const getSettings = cache(async () =>
  db.settings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} }),
);

export async function getBusinessTimezone(): Promise<string> {
  return (await getSettings()).businessTimezone;
}
