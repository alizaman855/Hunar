import "server-only";
import type { Prisma, Workspace } from "@prisma/client";
import { addDays, startOfTodayIn } from "@/lib/dates";
import { ADMIN_ACTOR } from "@/lib/session";
import { db } from "@/server/db";
import { getEmailProvider, isEmailConfigured, senderAddress } from "@/server/email";
import { EmailSendError, type OutgoingEmail } from "@/server/email/provider";
import { getSettings } from "@/server/settings";
import { effectiveDailyLimit } from "@/lib/warmup";
import { FIRST_FOLLOW_UP_DAYS } from "@/features/leads/constants";
import { suppressionLookup } from "@/features/leads/dedupe";
import { applyStatusChange } from "@/features/leads/status";
import { sendBlock, type SendBlock, type TemplateVars } from "@/features/email/render";
import { advanceAfterSend } from "@/server/outreach/sequence-timing";
import { markQuoteSent, quotePdf } from "@/features/quotes/server";

/** What EmailMessage.attachments holds: references, rendered at send time. */
export type AttachmentRef = { kind: "quote"; quoteId: string };
export const attachmentRefs = (json: unknown): AttachmentRef[] =>
  Array.isArray(json) ? (json as AttachmentRef[]).filter((a) => a?.kind === "quote" && typeof a.quoteId === "string") : [];

/** Renders attachment files (quote PDFs) for an outgoing email. */
export async function renderAttachments(json: unknown): Promise<NonNullable<OutgoingEmail["attachments"]>> {
  const out: NonNullable<OutgoingEmail["attachments"]> = [];
  for (const ref of attachmentRefs(json)) {
    const pdf = await quotePdf(ref.quoteId);
    if (!pdf) throw new EmailSendError("The attached quote no longer exists.");
    out.push({ filename: pdf.fileName, content: pdf.bytes, contentType: "application/pdf" });
  }
  return out;
}

/** Seconds between "Send" and the email actually going out (the Undo window). */
export const UNDO_SECONDS = 10;

/** Outreach emails counted against the daily limit today (tests excluded). */
export async function countSentToday(tz: string, client: Prisma.TransactionClient = db): Promise<number> {
  return client.emailMessage.count({
    where: {
      direction: "OUT",
      isTest: false,
      status: { in: ["QUEUED", "SENDING", "SENT"] },
      createdAt: { gte: startOfTodayIn(tz) },
    },
  });
}

export function signatureFor(workspace: Pick<Workspace, "defaultSignature">, fallback: string | null): string {
  return workspace.defaultSignature?.trim() || fallback?.trim() || "";
}

type LeadForVars = {
  contactPerson: string | null;
  businessName: string;
  productInterest: string | null;
  personalLine: string | null;
};

export function varsFor(lead: LeadForVars, signature: string): TemplateVars {
  return {
    contactPerson: lead.contactPerson,
    businessName: lead.businessName,
    productInterest: lead.productInterest,
    personalLine: lead.personalLine,
    signature,
  };
}

export async function blockFor(lead: { email: string | null; websiteDomain: string | null; doNotContact: boolean; emailBounced: boolean }): Promise<SendBlock | null> {
  const suppressed = (await suppressionLookup([lead]))(lead);
  return sendBlock(lead, suppressed);
}

/** Everything the compose dialog needs for one lead. */
export async function getSendContext(workspace: Workspace, lead: LeadForVars & { email: string | null; websiteDomain: string | null; doNotContact: boolean; emailBounced: boolean }) {
  const settings = await getSettings();
  const [templates, sentToday, block] = await Promise.all([
    db.emailTemplate.findMany({
      where: { workspaceId: workspace.id, archived: false },
      select: { id: true, name: true, subject: true, body: true, category: true },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
    countSentToday(settings.businessTimezone),
    blockFor(lead),
  ]);
  const signature = signatureFor(workspace, settings.signature);
  return {
    templates,
    vars: varsFor(lead, signature),
    block,
    toEmail: lead.email,
    fromName: workspace.fromName,
    fromAddress: senderAddress(),
    unsubscribeText: settings.unsubscribeText,
    sentToday,
    dailyLimit: effectiveDailyLimit(settings),
    configured: isEmailConfigured(),
    undoSeconds: UNDO_SECONDS,
  };
}
export type SendContext = Awaited<ReturnType<typeof getSendContext>>;

export function outgoingFrom(message: {
  fromName: string | null;
  fromEmail: string;
  toEmail: string;
  subject: string;
  bodyText: string;
  bodyHtml: string | null;
  inReplyTo?: string | null;
  references?: string | null;
}): OutgoingEmail {
  const headers: Record<string, string> = {
    // Lets mail apps offer a one-click "unsubscribe" that emails us; replies saying
    // "unsubscribe"/"stop" are handled by inbox polling.
    "List-Unsubscribe": `<mailto:${message.fromEmail}?subject=unsubscribe>`,
  };
  // Follow-ups reply in the same Gmail thread.
  if (message.inReplyTo) headers["In-Reply-To"] = message.inReplyTo;
  if (message.references) headers.References = message.references;
  return {
    from: { name: message.fromName ?? "Hunar", address: message.fromEmail },
    to: message.toEmail,
    replyTo: message.fromEmail,
    subject: message.subject,
    text: message.bodyText,
    html: message.bodyHtml ?? message.bodyText,
    headers,
  };
}

/** One advisory lock for all sends, so concurrent sends can't both take the last slot of the day. */
const SEND_LOCK = 4_242_001;

export class DailyLimitError extends Error {}

/**
 * Call inside a transaction before creating an outgoing email: serializes all
 * senders, then throws DailyLimitError when today's limit is used up.
 * One-off sends and sequence steps share the same limit.
 */
export async function reserveDailySlot(tx: Prisma.TransactionClient, tz: string, limit: number): Promise<number> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${SEND_LOCK})`;
  const sent = await countSentToday(tz, tx);
  if (sent >= limit) {
    throw new DailyLimitError(`Daily limit reached: ${sent} of ${limit} sent today. Try again tomorrow or raise the limit in Settings.`);
  }
  return sent;
}

/** When the last outreach email went (or is scheduled to go) out — for the 2–6 min gaps. */
export async function lastOutreachSendAt(client: Prisma.TransactionClient = db): Promise<Date | null> {
  const [queued, sent] = await Promise.all([
    client.emailMessage.aggregate({
      where: { direction: "OUT", isTest: false, status: { in: ["QUEUED", "SENDING"] } },
      _max: { scheduledFor: true },
    }),
    client.emailMessage.aggregate({ where: { direction: "OUT", isTest: false, status: "SENT" }, _max: { sentAt: true } }),
  ]);
  const a = queued._max.scheduledFor?.getTime() ?? 0;
  const b = sent._max.sentAt?.getTime() ?? 0;
  return a || b ? new Date(Math.max(a, b)) : null;
}

export type DispatchResult =
  | { status: "SENT"; messageId: string }
  | { status: "FAILED"; error: string }
  | { status: "SKIPPED"; reason: string };

/**
 * Sends a queued email exactly once. The QUEUED → SENDING claim is atomic, so the
 * browser's undo timer, "Send now" in the log and the send-queue cron can all call
 * this without ever sending twice. Re-checks the lead before sending (it may have
 * been marked do-not-contact, or replied, in the meantime).
 * Sequence emails advance their enrollment from the actual send time.
 */
export async function dispatchEmail(id: string, now: Date = new Date()): Promise<DispatchResult> {
  const claimed = await db.emailMessage.updateMany({
    where: { id, status: "QUEUED", direction: "OUT", scheduledFor: { lte: now } },
    data: { status: "SENDING", attempts: { increment: 1 } },
  });
  if (claimed.count === 0) {
    const current = await db.emailMessage.findUnique({ where: { id }, select: { status: true, scheduledFor: true } });
    if (!current) return { status: "SKIPPED", reason: "This email was cancelled." };
    if (current.status === "QUEUED") return { status: "SKIPPED", reason: "Not due yet." };
    return { status: "SKIPPED", reason: `Already ${current.status.toLowerCase()}.` };
  }

  const message = await db.emailMessage.findUniqueOrThrow({
    where: { id },
    include: {
      lead: true,
      enrollment: { include: { sequence: { include: { steps: { select: { order: true, delayDays: true } } } } } },
    },
  });

  if (message.lead) {
    const block = await blockFor(message.lead);
    if (block) {
      await db.$transaction(async (tx) => {
        await tx.emailMessage.update({ where: { id }, data: { status: "FAILED", error: `Not sent: ${block.message}` } });
        if (message.enrollment) await stopEnrollment(tx, message.enrollment.id, "STOPPED_MANUAL", `Not sent: ${block.message}`);
      });
      return { status: "FAILED", error: block.message };
    }
  }

  try {
    const attachments = await renderAttachments(message.attachments);
    const { messageId } = await getEmailProvider().send({ ...outgoingFrom(message), attachments });
    const sentAt = new Date();
    await db.$transaction(async (tx) => {
      const threadId = message.threadId ?? message.enrollment?.threadId ?? messageId;
      await tx.emailMessage.update({ where: { id }, data: { status: "SENT", sentAt, messageId, threadId, error: null } });
      if (message.lead && !message.isTest) await applySentEffects(tx, message.lead, message.subject, id, sentAt);
      if (message.lead && !message.isTest) {
        for (const ref of attachmentRefs(message.attachments)) await markQuoteSent(tx, ref.quoteId, { actor: ADMIN_ACTOR, via: "email", now: sentAt });
      }
      const e = message.enrollment;
      if (e) {
        const next = advanceAfterSend(e, e.sequence.steps, sentAt);
        await tx.sequenceEnrollment.update({
          where: { id: e.id },
          data: {
            currentStep: next.currentStep,
            lastStepAt: next.lastStepAt,
            threadId: e.threadId ?? messageId,
            // A pause/stop during sending keeps its status; only ACTIVE moves on.
            ...(e.status === "ACTIVE"
              ? { status: next.status, nextRunAt: next.nextRunAt, completedAt: next.status === "COMPLETED" ? next.completedAt : null }
              : {}),
          },
        });
      }
    });
    return { status: "SENT", messageId };
  } catch (error) {
    const text = error instanceof EmailSendError ? error.message : `Sending failed: ${error instanceof Error ? error.message : String(error)}`;
    console.error(`[email] send ${id} failed`, error);
    await db.$transaction(async (tx) => {
      await tx.emailMessage.update({ where: { id }, data: { status: "FAILED", error: text } });
      // Pause rather than retry forever (e.g. a wrong app password); resume from the sequence page.
      if (message.enrollment?.status === "ACTIVE") {
        await tx.sequenceEnrollment.update({
          where: { id: message.enrollment.id },
          data: { status: "PAUSED", stopReason: text, nextRunAt: null },
        });
      }
    });
    return { status: "FAILED", error: text };
  }
}

/** Stops an enrollment and cancels its not-yet-sent emails. */
export async function stopEnrollment(
  tx: Prisma.TransactionClient,
  enrollmentId: string,
  status: "STOPPED_MANUAL" | "STOPPED_REPLIED" | "COMPLETED",
  reason: string,
) {
  await tx.sequenceEnrollment.update({
    where: { id: enrollmentId },
    data: { status, stopReason: reason, stoppedAt: new Date(), nextRunAt: null },
  });
  await tx.emailMessage.deleteMany({ where: { enrollmentId, status: "QUEUED" } });
}

/** EMAIL_SENT activity, contact dates, NOT_CONTACTED → MESSAGED, follow-up in 3 days. */
async function applySentEffects(
  tx: Prisma.TransactionClient,
  lead: { id: string; status: Parameters<typeof applyStatusChange>[1]["status"]; firstContactAt: Date | null; nextFollowUpAt: Date | null; primaryChannel: string | null },
  subject: string,
  emailId: string,
  sentAt: Date,
) {
  await tx.activity.create({
    data: { leadId: lead.id, type: "EMAIL_SENT", content: subject, metadata: { emailId }, createdByEmail: ADMIN_ACTOR },
  });
  await tx.lead.update({
    where: { id: lead.id },
    data: {
      lastContactAt: sentAt,
      firstContactAt: lead.firstContactAt ?? sentAt,
      ...(lead.primaryChannel ? {} : { primaryChannel: "EMAIL" as const }),
    },
  });
  if (lead.status === "NOT_CONTACTED") {
    await applyStatusChange(tx, { ...lead, firstContactAt: lead.firstContactAt ?? sentAt }, "MESSAGED", {
      userEmail: ADMIN_ACTOR,
      via: "email",
      now: sentAt,
    });
  }
  await tx.lead.update({ where: { id: lead.id }, data: { nextFollowUpAt: addDays(sentAt, FIRST_FOLLOW_UP_DAYS) } });
}

/** Dispatches every queued email whose undo window has passed (send-queue cron). */
export async function dispatchDueEmails(limit = 20, now: Date = new Date()) {
  const due = await db.emailMessage.findMany({
    where: { status: "QUEUED", direction: "OUT", scheduledFor: { lte: now } },
    select: { id: true },
    orderBy: { scheduledFor: "asc" },
    take: limit,
  });
  const results = { sent: 0, failed: 0, skipped: 0 };
  for (const { id } of due) {
    const r = await dispatchEmail(id, now);
    if (r.status === "SENT") results.sent++;
    else if (r.status === "FAILED") results.failed++;
    else results.skipped++;
  }
  return { due: due.length, ...results };
}
