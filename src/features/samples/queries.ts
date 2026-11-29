import "server-only";
import { db } from "@/server/db";
import { numOrNull } from "@/features/sales/server";

/** Samples of a workspace; `inTransit` = sent but not delivered yet. */
export async function listSamples(workspaceId: string, inTransit: boolean) {
  const rows = await db.sample.findMany({
    where: { lead: { workspaceId }, ...(inTransit ? { sentAt: { not: null }, deliveredAt: null } : {}) },
    orderBy: [{ sentAt: "desc" }, { createdAt: "desc" }],
    take: 500,
    include: { lead: { select: { id: true, businessName: true } }, supplier: { select: { id: true, name: true } } },
  });
  return rows.map((s) => ({ ...s, cost: numOrNull(s.cost) }));
}
export type SampleRow = Awaited<ReturnType<typeof listSamples>>[number];

export async function countSamplesInTransit(workspaceId: string) {
  return db.sample.count({ where: { lead: { workspaceId }, sentAt: { not: null }, deliveredAt: null } });
}
