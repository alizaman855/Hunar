import "server-only";
import type { LeadStatus, Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { senderAddress } from "@/server/email";
import { getSettings } from "@/server/settings";
import { effectiveDailyLimit } from "@/lib/warmup";
import { recipientTimezone } from "@/lib/timezones";
import { dueStep } from "@/server/outreach/sequence-timing";
import { buildReferences, inSendingWindow, nextSendSlot, nextWindowStart, randomGapMs, replySubject } from "@/server/outreach/window";
import { suppressionLookup } from "@/features/leads/dedupe";
import { buildEmailParts, renderTemplate, sendBlock } from "@/features/email/render";
import {
  countSentToday,
  DailyLimitError,
  lastOutreachSendAt,
  reserveDailySlot,
  signatureFor,
  stopEnrollment,
  varsFor,
} from "@/features/email/send";

/** Statuses meaning the conversation moved on — the sequence must not keep emailing. */
const MOVED_ON: LeadStatus[] = ["REPLIED", "QUOTED", "SAMPLE_SENT", "ORDER", "LOST"];
const STATUS_LABEL: Record<LeadStatus, string> = {
  NOT_CONTACTED: "Not contacted",
  MESSAGED: "Messaged",
  REPLIED: "Replied",
  QUOTED: "Quoted",
  SAMPLE_SENT: "Sample sent",
  ORDER: "Order",
  LOST: "Lost",
};

export type PlanItem = {
  enrollmentId: string;
  lead: string;
  sequence: string;
  step: number; // 1-based for humans
  action: "queue-email" | "dm-task" | "wait-window" | "daily-limit" | "stop" | "pause" | "complete" | "skip";
  detail: string;
  at?: string;
};

export type RunSummary = {
  dryRun: boolean;
  due: number;
  queued: number;
  dmTasks: number;
  waitingForWindow: number;
  dailyLimitReached: boolean;
  stopped: number;
  paused: number;
  completed: number;
  plan: PlanItem[];
};

type RunOptions = { now?: Date; dryRun?: boolean; batchSize?: number; random?: () => number };

/**
 * Processes due sequence enrollments. Each enrollment advances by at most ONE step
 * per run (see sequence-timing.ts); email steps are queued with random 2–6 min gaps
 * and sent by the send-queue job, which also advances the enrollment from the real
 * send time. DM steps create a DmTask and wait until it's marked sent or skipped on the DM tasks page.
 */
export async function runSequences(opts: RunOptions = {}): Promise<RunSummary> {
  const now = opts.now ?? new Date();
  const dryRun = Boolean(opts.dryRun);
  const random = opts.random ?? Math.random;
  const settings = await getSettings();
  const dailyLimit = effectiveDailyLimit(settings, now);

  const enrollments = await db.sequenceEnrollment.findMany({
    where: { status: "ACTIVE", nextRunAt: { lte: now } },
    orderBy: { nextRunAt: "asc" },
    take: opts.batchSize ?? 50,
    include: {
      lead: { include: { workspace: true } },
      sequence: { include: { steps: { orderBy: { order: "asc" }, include: { template: true } } } },
      emails: {
        where: { direction: "OUT" },
        orderBy: { createdAt: "asc" },
        select: { id: true, status: true, subject: true, messageId: true, references: true },
      },
      dmTasks: { where: { status: "PENDING" }, select: { id: true, sequenceStepId: true } },
    },
  });

  const summary: RunSummary = {
    dryRun,
    due: enrollments.length,
    queued: 0,
    dmTasks: 0,
    waitingForWindow: 0,
    dailyLimitReached: false,
    stopped: 0,
    paused: 0,
    completed: 0,
    plan: [],
  };
  if (!enrollments.length) return summary;

  const isSuppressed = await suppressionLookup(enrollments.map((e) => e.lead));
  let sentToday = await countSentToday(settings.businessTimezone);
  let lastSend = await lastOutreachSendAt();

  for (const e of enrollments) {
    const lead = e.lead;
    const step = dueStep(e, e.sequence.steps, now);
    const base = { enrollmentId: e.id, lead: lead.businessName, sequence: e.sequence.name, step: e.currentStep + 1 };
    const note = (action: PlanItem["action"], detail: string, at?: Date) =>
      summary.plan.push({ ...base, action, detail, ...(at ? { at: at.toISOString() } : {}) });

    const update = async (data: Prisma.SequenceEnrollmentUpdateInput) => {
      if (!dryRun) await db.sequenceEnrollment.update({ where: { id: e.id }, data });
    };
    const stop = async (status: "STOPPED_MANUAL" | "STOPPED_REPLIED", reason: string) => {
      summary.stopped++;
      note("stop", reason);
      if (!dryRun) await db.$transaction((tx) => stopEnrollment(tx, e.id, status, reason));
    };
    const pause = async (reason: string) => {
      summary.paused++;
      note("pause", reason);
      await update({ status: "PAUSED", stopReason: reason, nextRunAt: null });
    };

    if (!step) {
      if (e.currentStep >= e.sequence.steps.length) {
        summary.completed++;
        note("complete", "All steps done");
        await update({ status: "COMPLETED", completedAt: now, nextRunAt: null });
      } else note("skip", "Nothing due");
      continue;
    }
    if (!e.sequence.active) {
      await pause("The sequence is switched off");
      continue;
    }
    if (e.emails.some((m) => m.status === "QUEUED" || m.status === "SENDING")) {
      note("skip", "An email for this lead is already queued");
      continue;
    }
    if (lead.doNotContact) {
      await stop("STOPPED_MANUAL", "Lead is marked Do not contact");
      continue;
    }
    if (MOVED_ON.includes(lead.status)) {
      await stop(lead.status === "REPLIED" ? "STOPPED_REPLIED" : "STOPPED_MANUAL", `Lead moved to ${STATUS_LABEL[lead.status]}`);
      continue;
    }

    // ── DM task step ──
    if (step.channel === "DM_TASK") {
      if (e.dmTasks.some((t) => t.sequenceStepId === step.id)) {
        note("skip", "DM task already waiting");
        continue;
      }
      summary.dmTasks++;
      note("dm-task", lead.instagram ? `DM @${lead.instagram}` : "DM task (no Instagram handle on the lead)");
      if (!dryRun) {
        const signature = signatureFor(lead.workspace, settings.signature);
        const message = step.dmMessage ? renderTemplate({ subject: "-", body: step.dmMessage }, varsFor(lead, signature)).body : null;
        await db.$transaction([
          db.dmTask.create({
            data: { workspaceId: lead.workspaceId, leadId: lead.id, enrollmentId: e.id, sequenceStepId: step.id, dueAt: now, message },
          }),
          // Waits for "Mark as sent" on the DM task to advance.
          db.sequenceEnrollment.update({ where: { id: e.id }, data: { nextRunAt: null } }),
        ]);
      }
      continue;
    }

    // ── Email step ──
    const block = sendBlock(lead, isSuppressed(lead));
    if (block) {
      await stop("STOPPED_MANUAL", block.message);
      continue;
    }
    if (!step.template) {
      await pause(`Step ${step.order + 1} has no email template`);
      continue;
    }

    const tz = recipientTimezone(lead);
    if (!inSendingWindow(now, tz, settings.sendWindowStartHour, settings.sendWindowEndHour)) {
      const opens = nextWindowStart(now, tz, settings.sendWindowStartHour, settings.sendWindowEndHour);
      summary.waitingForWindow++;
      note("wait-window", `Outside ${settings.sendWindowStartHour}:00–${settings.sendWindowEndHour}:00 in ${tz}`, opens);
      await update({ nextRunAt: opens });
      continue;
    }

    if (sentToday >= dailyLimit) {
      summary.dailyLimitReached = true;
      note("daily-limit", `${sentToday} of ${dailyLimit} sent today — waits for tomorrow`);
      continue; // stays due; picked up on a later run
    }

    const signature = signatureFor(lead.workspace, settings.signature);
    const rendered = renderTemplate(step.template, varsFor(lead, signature));
    if (rendered.blockers.length) {
      await pause(rendered.blockers[0]!);
      continue;
    }

    // Thread follow-ups onto the first email of this enrollment.
    const sent = e.emails.filter((m) => m.status === "SENT" && m.messageId);
    const first = sent[0];
    const last = sent.at(-1);
    const subject = first ? replySubject(first.subject) : rendered.subject;
    const inReplyTo = last?.messageId ?? null;
    const references = last ? buildReferences(last.references, last.messageId) : null;

    const slot = nextSendSlot(now, lastSend, randomGapMs(settings.minGapMinutes, settings.maxGapMinutes, random));
    const parts = buildEmailParts(rendered.body, settings.unsubscribeText);

    if (dryRun) {
      summary.queued++;
      sentToday++;
      lastSend = slot;
      note("queue-email", `${subject} → ${lead.email}`, slot);
      continue;
    }

    try {
      await db.$transaction(async (tx) => {
        await reserveDailySlot(tx, settings.businessTimezone, dailyLimit);
        await tx.emailMessage.create({
          data: {
            leadId: lead.id,
            workspaceId: lead.workspaceId,
            enrollmentId: e.id,
            sequenceStepId: step.id,
            templateId: step.template!.id,
            direction: "OUT",
            fromEmail: senderAddress(),
            fromName: lead.workspace.fromName,
            toEmail: lead.email!,
            subject,
            bodyText: parts.text,
            bodyHtml: parts.html,
            inReplyTo,
            references,
            threadId: e.threadId,
            status: "QUEUED",
            scheduledFor: slot,
          },
        });
        // In flight: send-queue sends it and sets the next step's time from the real send.
        await tx.sequenceEnrollment.update({ where: { id: e.id }, data: { nextRunAt: null } });
      });
      summary.queued++;
      sentToday++;
      lastSend = slot;
      note("queue-email", `${subject} → ${lead.email}`, slot);
    } catch (error) {
      if (error instanceof DailyLimitError) {
        summary.dailyLimitReached = true;
        note("daily-limit", error.message);
        sentToday = dailyLimit;
        continue;
      }
      throw error;
    }
  }

  return summary;
}
