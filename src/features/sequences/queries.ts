import "server-only";
import { notFound } from "next/navigation";
import type { EnrollmentStatus } from "@prisma/client";
import { db } from "@/server/db";

export async function listSequences(workspaceId: string) {
  const sequences = await db.sequence.findMany({
    where: { workspaceId },
    orderBy: { name: "asc" },
    include: {
      steps: { orderBy: { order: "asc" }, include: { template: { select: { name: true } } } },
    },
  });
  const counts = await db.sequenceEnrollment.groupBy({
    by: ["sequenceId", "status"],
    where: { sequenceId: { in: sequences.map((s) => s.id) } },
    _count: { _all: true },
  });
  return sequences.map((s) => ({
    ...s,
    counts: Object.fromEntries(counts.filter((c) => c.sequenceId === s.id).map((c) => [c.status, c._count._all])) as Partial<
      Record<EnrollmentStatus, number>
    >,
  }));
}

export async function getSequenceDetail(workspaceId: string, id: string) {
  const sequence = await db.sequence.findFirst({
    where: { id, workspaceId },
    include: { steps: { orderBy: { order: "asc" }, include: { template: { select: { id: true, name: true } } } } },
  });
  if (!sequence) notFound();

  const enrollments = await db.sequenceEnrollment.findMany({
    where: { sequenceId: id },
    orderBy: [{ status: "asc" }, { nextRunAt: "asc" }, { createdAt: "desc" }],
    take: 500,
    include: {
      lead: { select: { id: true, businessName: true, email: true, country: true, timezone: true, status: true } },
      emails: {
        where: { direction: "OUT" },
        orderBy: { createdAt: "desc" },
        select: { id: true, status: true, scheduledFor: true, sentAt: true, sequenceStepId: true },
      },
      dmTasks: { where: { status: "PENDING" }, select: { id: true } },
    },
  });

  return {
    sequence,
    enrollments: enrollments.map((e) => ({
      id: e.id,
      status: e.status,
      currentStep: e.currentStep,
      nextRunAt: e.nextRunAt,
      lastStepAt: e.lastStepAt,
      startedAt: e.startedAt,
      stopReason: e.stopReason,
      lead: e.lead,
      queuedFor: e.emails.find((m) => m.status === "QUEUED" || m.status === "SENDING")?.scheduledFor ?? null,
      sentCount: e.emails.filter((m) => m.status === "SENT").length,
      waitingOnDm: e.dmTasks.length > 0,
    })),
  };
}
export type SequenceDetail = Awaited<ReturnType<typeof getSequenceDetail>>;
export type EnrollmentRow = SequenceDetail["enrollments"][number];
