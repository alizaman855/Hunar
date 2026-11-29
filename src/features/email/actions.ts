"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { fail, ok, type ActionResult } from "@/lib/action";
import { db } from "@/server/db";
import { requireWorkspace } from "@/server/auth/guards";
import { getEmailProvider, senderAddress } from "@/server/email";
import { EmailSendError } from "@/server/email/provider";
import { getSettings } from "@/server/settings";
import { buildEmailParts, renderTemplate } from "@/features/email/render";
import {
  blockFor,
  countSentToday,
  dispatchEmail,
  outgoingFrom,
  signatureFor,
  UNDO_SECONDS,
  varsFor,
  type DispatchResult,
} from "@/features/email/send";

const composeSchema = z.object({
  templateId: z.string().min(1).nullable().optional(),
  subject: z.string().max(300),
  body: z.string().max(20_000),
  idempotencyKey: z.string().uuid(),
});
export type ComposeInput = z.infer<typeof composeSchema>;

function revalidate(ws: string, leadId?: string | null) {
  revalidatePath(`/${ws}/outreach/emails`);
  revalidatePath(`/all/outreach/emails`);
  if (leadId) {
    revalidatePath(`/${ws}/leads/${leadId}`);
    revalidatePath(`/${ws}/leads`, "layout");
  }
}

/** One advisory lock for all sends, so two tabs can't both take the last slot of the day. */
const SEND_LOCK = 4_242_001;

/**
 * Queues an email to a lead; it goes out after the Undo window. Idempotent per
 * compose (`idempotencyKey`), so a double-click can't create two emails.
 */
export async function queueEmail(
  ws: string,
  leadId: string,
  input: ComposeInput,
): Promise<ActionResult<{ id: string; scheduledFor: string }>> {
  const { workspace } = await requireWorkspace(ws);
  const parsed = composeSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid email.");
  const { templateId, subject, body, idempotencyKey } = parsed.data;

  const existing = await db.emailMessage.findUnique({ where: { idempotencyKey } });
  if (existing) return ok({ id: existing.id, scheduledFor: (existing.scheduledFor ?? existing.createdAt).toISOString() });

  const lead = await db.lead.findFirst({ where: { id: leadId, workspaceId: workspace.id } });
  if (!lead) return fail("Lead not found.");
  const block = await blockFor(lead);
  if (block) return fail(block.message);

  const settings = await getSettings();
  const rendered = renderTemplate({ subject, body }, varsFor(lead, signatureFor(workspace, settings.signature)));
  if (rendered.blockers.length) return fail(rendered.blockers[0]!);
  const parts = buildEmailParts(rendered.body, settings.unsubscribeText);

  if (templateId) {
    const t = await db.emailTemplate.findFirst({ where: { id: templateId, workspaceId: workspace.id }, select: { id: true } });
    if (!t) return fail("Template not found.");
  }

  try {
    const message = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${SEND_LOCK})`;
      const sent = await countSentToday(settings.businessTimezone, tx);
      if (sent >= settings.dailyEmailLimit) {
        throw new LimitError(`Daily limit reached: ${sent} of ${settings.dailyEmailLimit} sent today. Try again tomorrow or raise the limit in Settings.`);
      }
      return tx.emailMessage.create({
        data: {
          leadId: lead.id,
          workspaceId: workspace.id,
          templateId: templateId ?? null,
          direction: "OUT",
          fromEmail: senderAddress(),
          fromName: workspace.fromName,
          toEmail: lead.email!,
          subject: rendered.subject,
          bodyText: parts.text,
          bodyHtml: parts.html,
          status: "QUEUED",
          scheduledFor: new Date(Date.now() + UNDO_SECONDS * 1000),
          idempotencyKey,
        },
      });
    });
    revalidate(ws, lead.id);
    return ok({ id: message.id, scheduledFor: message.scheduledFor!.toISOString() });
  } catch (error) {
    if (error instanceof LimitError) return fail(error.message);
    // Two concurrent submits with the same key: return the one that won.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const winner = await db.emailMessage.findUnique({ where: { idempotencyKey } });
      if (winner) return ok({ id: winner.id, scheduledFor: (winner.scheduledFor ?? winner.createdAt).toISOString() });
    }
    throw error;
  }
}

class LimitError extends Error {}

async function ownedMessage(workspaceId: string, id: string) {
  return db.emailMessage.findFirst({
    where: { id, workspaceId },
    select: { id: true, leadId: true, status: true },
  });
}

/** Undo: deletes the email if it hasn't started sending. */
export async function cancelQueuedEmail(ws: string, id: string): Promise<ActionResult> {
  const { workspace } = await requireWorkspace(ws);
  const message = await ownedMessage(workspace.id, id);
  if (!message) return fail("Email not found.");
  const { count } = await db.emailMessage.deleteMany({ where: { id, status: "QUEUED" } });
  if (count === 0) return fail("Too late — this email is already being sent.");
  revalidate(ws, message.leadId);
  return ok(undefined);
}

/**
 * Sends a queued email now (end of the Undo countdown, or "Send now" in the log).
 * Waits out the rest of the Undo window if called a moment early.
 */
export async function sendQueuedEmail(ws: string, id: string): Promise<ActionResult<DispatchResult>> {
  const { workspace } = await requireWorkspace(ws);
  const message = await db.emailMessage.findFirst({
    where: { id, workspaceId: workspace.id },
    select: { id: true, leadId: true, scheduledFor: true },
  });
  if (!message) return fail("This email was cancelled.");

  const wait = (message.scheduledFor?.getTime() ?? 0) - Date.now();
  if (wait > 0 && wait <= (UNDO_SECONDS + 2) * 1000) await new Promise((r) => setTimeout(r, wait));

  const result = await dispatchEmail(id);
  revalidate(ws, message.leadId);
  return ok(result);
}

const testSchema = z.object({
  subject: z.string().max(300),
  body: z.string().max(20_000),
  templateId: z.string().min(1).nullable().optional(),
  leadId: z.string().min(1).nullable().optional(),
});

/**
 * Sends the email to our own mailbox right away, rendered with the selected lead's
 * data (or sample data). Marked as a test: not linked to the lead, not counted
 * against the daily limit, no lead side effects.
 */
export async function sendTestEmail(ws: string, input: z.infer<typeof testSchema>): Promise<ActionResult<{ to: string }>> {
  const { workspace } = await requireWorkspace(ws);
  const parsed = testSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid email.");
  const settings = await getSettings();
  const signature = signatureFor(workspace, settings.signature);

  const lead = parsed.data.leadId
    ? await db.lead.findFirst({ where: { id: parsed.data.leadId, workspaceId: workspace.id } })
    : null;
  const vars = varsFor(
    lead ?? { contactPerson: "James", businessName: "Iron Fist Boxing", productInterest: "boxing gloves", personalLine: "Loved the new fight-night reel on your page." },
    signature,
  );
  const rendered = renderTemplate(parsed.data, vars);
  const hard = rendered.blockers.filter((b) => !b.startsWith("{{personalLine}}"));
  if (hard.length) return fail(hard[0]!);

  const parts = buildEmailParts(rendered.body, settings.unsubscribeText);
  const to = senderAddress();
  const record = await db.emailMessage.create({
    data: {
      leadId: null,
      workspaceId: workspace.id,
      templateId: parsed.data.templateId ?? null,
      direction: "OUT",
      isTest: true,
      fromEmail: to,
      fromName: workspace.fromName,
      toEmail: to,
      subject: `[TEST] ${rendered.subject}`,
      bodyText: parts.text,
      bodyHtml: parts.html,
      status: "SENDING",
      attempts: 1,
    },
  });

  try {
    const { messageId } = await getEmailProvider().send(outgoingFrom(record));
    await db.emailMessage.update({ where: { id: record.id }, data: { status: "SENT", sentAt: new Date(), messageId, threadId: messageId } });
    revalidate(ws);
    return ok({ to });
  } catch (error) {
    const text = error instanceof EmailSendError ? error.message : `Sending failed: ${error instanceof Error ? error.message : String(error)}`;
    await db.emailMessage.update({ where: { id: record.id }, data: { status: "FAILED", error: text } });
    revalidate(ws);
    return fail(text);
  }
}
