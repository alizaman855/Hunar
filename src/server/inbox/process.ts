import "server-only";
import type { Lead, Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { applyStatusChange } from "@/features/leads/status";
import { stopEnrollment } from "@/features/email/send";
import {
  bounceDetails,
  isAutoReply,
  isBounce,
  isBulk,
  isOptOut,
  snippet,
  type InboundMail,
} from "@/server/inbox/classify";
import type { Cursor, InboxSource } from "@/server/inbox/source";

export type InboundOutcome =
  | { kind: "reply"; leadId: string; optOut: boolean; via: "thread" | "sender" }
  | { kind: "auto-reply"; leadId: string }
  | { kind: "bounce"; leadId: string | null; emailId: string | null }
  | { kind: "unassigned" }
  | { kind: "skipped"; reason: "duplicate" | "own-mail" | "bulk" | "unmatched-bounce" };

type Tx = Prisma.TransactionClient;

/**
 * Effects of a real reply from a lead (also used when an Unassigned email is linked):
 * EMAIL_REPLY activity, NOT_CONTACTED/MESSAGED → REPLIED, stop active/paused
 * sequences (cancelling unsent steps). Opt-out wording → Suppression + Do not contact.
 */
export async function applyReplyEffects(tx: Tx, lead: Lead, mail: { text: string; subject: string; emailId: string }, optOut: boolean) {
  await tx.activity.create({
    data: {
      leadId: lead.id,
      type: "EMAIL_REPLY",
      content: snippet(mail.text) || mail.subject,
      metadata: { emailId: mail.emailId, optOut },
      createdByEmail: null,
    },
  });

  if (lead.status === "NOT_CONTACTED" || lead.status === "MESSAGED") {
    await applyStatusChange(tx, lead, "REPLIED", { userEmail: null, via: "reply" });
  }

  const running = await tx.sequenceEnrollment.findMany({
    where: { leadId: lead.id, status: { in: ["ACTIVE", "PAUSED"] } },
    select: { id: true },
  });
  for (const e of running) await stopEnrollment(tx, e.id, "STOPPED_REPLIED", optOut ? "Replied asking to stop" : "Lead replied");

  if (optOut && lead.email) {
    await tx.suppression.upsert({
      where: { email: lead.email },
      create: { email: lead.email, reason: "UNSUBSCRIBED", leadId: lead.id, note: `Reply: “${snippet(mail.text, 120)}”` },
      update: {},
    });
    await tx.lead.update({ where: { id: lead.id }, data: { doNotContact: true, unsubscribedAt: new Date() } });
    // Anything still queued for this lead (one-off sends included) is cancelled.
    await tx.emailMessage.deleteMany({ where: { leadId: lead.id, status: "QUEUED" } });
    await tx.activity.create({
      data: { leadId: lead.id, type: "NOTE", content: "Opted out by reply — added to the suppression list and marked Do not contact.", createdByEmail: null },
    });
  }
}

function inboundRow(mail: InboundMail, extra: Partial<Prisma.EmailMessageUncheckedCreateInput>): Prisma.EmailMessageUncheckedCreateInput {
  return {
    direction: "IN",
    status: "RECEIVED",
    fromEmail: mail.fromAddress ?? "unknown",
    fromName: mail.fromName,
    toEmail: mail.toAddress ?? env().SMTP_USER ?? "",
    subject: mail.subject || "(no subject)",
    bodyText: mail.text || "",
    bodyHtml: mail.html,
    messageId: mail.messageId,
    inReplyTo: mail.inReplyTo,
    references: mail.references.join(" ") || null,
    receivedAt: mail.date ?? new Date(),
    ...extra,
  };
}

/** Matches one inbound email and applies its effects. With dryRun nothing is written. */
export async function processInbound(mail: InboundMail, opts: { dryRun?: boolean } = {}): Promise<InboundOutcome> {
  const dryRun = Boolean(opts.dryRun);
  const ourAddress = (env().SMTP_USER ?? "").toLowerCase();

  if (mail.messageId && (await db.emailMessage.findUnique({ where: { messageId: mail.messageId }, select: { id: true } }))) {
    return { kind: "skipped", reason: "duplicate" };
  }
  if (mail.fromAddress && mail.fromAddress === ourAddress) return { kind: "skipped", reason: "own-mail" };

  // ── Bounces ──
  if (isBounce(mail)) {
    const { recipients, messageIds, reason } = bounceDetails(mail);
    const original =
      (messageIds.length
        ? await db.emailMessage.findFirst({ where: { direction: "OUT", messageId: { in: messageIds } }, orderBy: { createdAt: "desc" } })
        : null) ??
      (recipients.length
        ? await db.emailMessage.findFirst({
            where: { direction: "OUT", isTest: false, status: "SENT", toEmail: { in: recipients } },
            orderBy: { sentAt: "desc" },
          })
        : null);
    if (!original) return { kind: "skipped", reason: "unmatched-bounce" };
    if (!dryRun) {
      await db.$transaction(async (tx) => {
        await tx.emailMessage.update({
          where: { id: original.id },
          data: { status: "BOUNCED", error: `Bounced${reason ? `: ${reason}` : ""}` },
        });
        if (original.leadId) {
          await tx.lead.update({ where: { id: original.leadId }, data: { emailBounced: true } });
          const running = await tx.sequenceEnrollment.findMany({
            where: { leadId: original.leadId, status: { in: ["ACTIVE", "PAUSED"] } },
            select: { id: true },
          });
          for (const e of running) await stopEnrollment(tx, e.id, "STOPPED_MANUAL", "Email bounced");
          await tx.activity.create({
            data: {
              leadId: original.leadId,
              type: "NOTE",
              content: `Email to ${original.toEmail} bounced${reason ? `: ${reason}` : ""}. Fix the address before emailing again.`,
              createdByEmail: null,
            },
          });
        }
      });
    }
    return { kind: "bounce", leadId: original.leadId, emailId: original.id };
  }

  if (isBulk(mail)) return { kind: "skipped", reason: "bulk" };

  // ── Match: thread first, then sender ──
  const ids = [...(mail.inReplyTo ? [mail.inReplyTo] : []), ...mail.references];
  const threadMatch = ids.length
    ? await db.emailMessage.findFirst({
        where: { direction: "OUT", isTest: false, messageId: { in: ids }, leadId: { not: null } },
        orderBy: { createdAt: "desc" },
        include: { lead: true },
      })
    : null;
  let lead: Lead | null = threadMatch?.lead ?? null;
  const via: "thread" | "sender" = lead ? "thread" : "sender";
  if (!lead && mail.fromAddress) {
    lead = await db.lead.findFirst({ where: { email: mail.fromAddress }, orderBy: { updatedAt: "desc" } });
  }

  if (!lead) {
    if (!dryRun) await db.emailMessage.create({ data: inboundRow(mail, { leadId: null, workspaceId: null, threadId: mail.messageId }) });
    return { kind: "unassigned" };
  }

  const threadId = threadMatch?.threadId ?? null;

  if (isAutoReply(mail)) {
    if (!dryRun) {
      // Kept on the lead for context, but not a real reply: no status change, no notification.
      await db.emailMessage.create({
        data: inboundRow(mail, { leadId: lead.id, workspaceId: lead.workspaceId, threadId, readAt: new Date() }),
      });
    }
    return { kind: "auto-reply", leadId: lead.id };
  }

  const optOut = isOptOut(mail);
  if (!dryRun) {
    const matched = lead;
    await db.$transaction(async (tx) => {
      const row = await tx.emailMessage.create({
        data: inboundRow(mail, { leadId: matched.id, workspaceId: matched.workspaceId, threadId }),
      });
      await applyReplyEffects(tx, matched, { text: mail.text, subject: mail.subject, emailId: row.id }, optOut);
    });
  }
  return { kind: "reply", leadId: lead.id, optOut, via };
}

export type PollSummary = {
  dryRun: boolean;
  fetched: number;
  replies: number;
  optOuts: number;
  autoReplies: number;
  bounces: number;
  unassigned: number;
  skipped: Record<string, number>;
  details: { from: string | null; subject: string; outcome: string }[];
};

const CURSOR_ID = () => `imap:${env().SMTP_USER ?? "inbox"}`;

/** Fetches new inbox mail since the saved cursor and processes it in order. */
export async function pollInbox(source: InboxSource, opts: { dryRun?: boolean; sinceDays?: number; limit?: number } = {}): Promise<PollSummary> {
  const dryRun = Boolean(opts.dryRun);
  const id = CURSOR_ID();
  const saved = await db.inboxCursor.findUnique({ where: { id } });
  const cursor: Cursor = { uidValidity: saved?.uidValidity ?? null, lastUid: saved?.lastUid ?? 0 };

  const summary: PollSummary = { dryRun, fetched: 0, replies: 0, optOuts: 0, autoReplies: 0, bounces: 0, unassigned: 0, skipped: {}, details: [] };

  let result;
  try {
    result = await source.fetchNew(cursor, { sinceDays: opts.sinceDays ?? 14, limit: opts.limit ?? 100 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!dryRun) {
      await db.inboxCursor.upsert({
        where: { id },
        create: { id, lastError: message, lastPolledAt: new Date() },
        update: { lastError: message, lastPolledAt: new Date() },
      });
    }
    throw new Error(/auth|login|credentials/i.test(message) ? `Gmail IMAP login failed — check SMTP_USER / SMTP_PASS. (${message})` : message);
  }

  summary.fetched = result.messages.length;
  let lastUid = cursor.uidValidity === result.uidValidity ? cursor.lastUid : 0;

  for (const { uid, mail } of result.messages) {
    const outcome = await processInbound(mail, { dryRun });
    switch (outcome.kind) {
      case "reply":
        summary.replies++;
        if (outcome.optOut) summary.optOuts++;
        break;
      case "auto-reply":
        summary.autoReplies++;
        break;
      case "bounce":
        summary.bounces++;
        break;
      case "unassigned":
        summary.unassigned++;
        break;
      case "skipped":
        summary.skipped[outcome.reason] = (summary.skipped[outcome.reason] ?? 0) + 1;
        break;
    }
    if (outcome.kind !== "skipped" || dryRun) {
      summary.details.push({
        from: mail.fromAddress,
        subject: mail.subject,
        outcome: outcome.kind === "skipped" ? `skipped (${outcome.reason})` : outcome.kind === "reply" && outcome.optOut ? "reply (opt-out)" : outcome.kind,
      });
    }
    lastUid = Math.max(lastUid, uid);
    // Save progress after each message so a crash never reprocesses or skips mail.
    if (!dryRun) {
      await db.inboxCursor.upsert({
        where: { id },
        create: { id, uidValidity: result.uidValidity, lastUid, lastPolledAt: new Date(), lastError: null },
        update: { uidValidity: result.uidValidity, lastUid, lastPolledAt: new Date(), lastError: null },
      });
    }
  }

  if (!dryRun && result.messages.length === 0) {
    await db.inboxCursor.upsert({
      where: { id },
      create: { id, uidValidity: result.uidValidity, lastUid, lastPolledAt: new Date(), lastError: null },
      update: { uidValidity: result.uidValidity, lastPolledAt: new Date(), lastError: null },
    });
  }
  return summary;
}

