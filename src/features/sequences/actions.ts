"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { addDays } from "@/lib/dates";
import { fail, ok, type ActionResult } from "@/lib/action";
import { db } from "@/server/db";
import { requireWorkspace } from "@/server/auth/guards";
import { bulkEnroll } from "@/features/leads/actions";
import { stopEnrollment } from "@/features/email/send";

function revalidate(ws: string, sequenceId: string, leadId: string) {
  revalidatePath(`/${ws}/outreach/sequences`);
  revalidatePath(`/${ws}/outreach/sequences/${sequenceId}`);
  revalidatePath(`/${ws}/leads/${leadId}`);
}

async function ownedEnrollment(workspaceId: string, id: string) {
  return db.sequenceEnrollment.findFirst({
    where: { id, lead: { workspaceId } },
    include: {
      sequence: { include: { steps: { orderBy: { order: "asc" }, select: { id: true, order: true, delayDays: true } } } },
      dmTasks: { where: { status: "PENDING" }, select: { sequenceStepId: true } },
    },
  });
}

/** Enroll one lead (lead page). Same rules as bulk enroll. */
export async function enrollLead(ws: string, leadId: string, sequenceId: string): Promise<ActionResult<{ message: string }>> {
  const res = await bulkEnroll(ws, [leadId], sequenceId);
  if (!res.ok) return res;
  const { enrolled, skipped } = res.data;
  if (enrolled) return ok({ message: "Enrolled — the first step goes out on the next run, inside the lead's sending window." });
  if (skipped.alreadyActive) return fail("This lead is already in an active sequence. Stop that one first.");
  if (skipped.doNotContact) return fail("This lead is marked Do not contact.");
  if (skipped.noEmail) return fail("This lead has no email address, and the first step is an email.");
  if (skipped.suppressed) return fail("This lead's email is on the suppression list.");
  return fail("Couldn't enroll this lead.");
}

export async function pauseEnrollment(ws: string, id: string): Promise<ActionResult> {
  const { workspace } = await requireWorkspace(ws);
  const e = await ownedEnrollment(workspace.id, id);
  if (!e) return fail("Enrollment not found.");
  if (e.status !== "ACTIVE") return fail("Only active enrollments can be paused.");
  await db.$transaction([
    db.sequenceEnrollment.update({ where: { id }, data: { status: "PAUSED", stopReason: "Paused manually", nextRunAt: null } }),
    // A step waiting in the send queue is cancelled; resuming queues it again.
    db.emailMessage.deleteMany({ where: { enrollmentId: id, status: "QUEUED" } }),
  ]);
  revalidate(ws, e.sequenceId, e.leadId);
  return ok(undefined);
}

/**
 * Resume keeps the gap-based timing: the current step is due `delayDays` after the
 * last actual send (or now, if that's already passed / nothing was sent yet).
 */
export async function resumeEnrollment(ws: string, id: string): Promise<ActionResult> {
  const { workspace } = await requireWorkspace(ws);
  const e = await ownedEnrollment(workspace.id, id);
  if (!e) return fail("Enrollment not found.");
  if (e.status !== "PAUSED") return fail("Only paused enrollments can be resumed.");

  const step = e.sequence.steps[e.currentStep];
  const now = new Date();
  let data: Prisma.SequenceEnrollmentUpdateInput;
  if (!step) {
    data = { status: "COMPLETED", completedAt: now, nextRunAt: null, stopReason: null };
  } else {
    const waitingOnDm = e.dmTasks.some((t) => t.sequenceStepId === step.id);
    const due = e.lastStepAt && e.currentStep > 0 ? addDays(e.lastStepAt, step.delayDays) : now;
    data = { status: "ACTIVE", stopReason: null, nextRunAt: waitingOnDm ? null : due > now ? due : now };
  }

  try {
    await db.sequenceEnrollment.update({ where: { id }, data });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return fail("This lead is already active in another sequence. Stop that one first.");
    }
    throw error;
  }
  revalidate(ws, e.sequenceId, e.leadId);
  return ok(undefined);
}

export async function stopEnrollmentAction(ws: string, id: string): Promise<ActionResult> {
  const { workspace } = await requireWorkspace(ws);
  const e = await ownedEnrollment(workspace.id, id);
  if (!e) return fail("Enrollment not found.");
  if (e.status !== "ACTIVE" && e.status !== "PAUSED") return fail("This enrollment has already ended.");
  await db.$transaction((tx) => stopEnrollment(tx, id, "STOPPED_MANUAL", "Stopped manually"));
  revalidate(ws, e.sequenceId, e.leadId);
  return ok(undefined);
}
