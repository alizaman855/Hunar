"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/action";
import { db } from "@/server/db";
import { requireWorkspace } from "@/server/auth/guards";
import { generateCached } from "@/server/ai";
import { replySubject } from "@/server/outreach/window";
import { cleanFirstLine, cleanReplyDraft, firstLinePrompt, replyDraftPrompt } from "@/features/ai/prompts";

const leadSelect = { id: true, businessName: true, website: true, instagram: true, productInterest: true, notes: true } as const;
type LeadForLine = { id: string; businessName: string; website: string | null; instagram: string | null; productInterest: string | null; notes: string | null };

function firstLineFor(lead: LeadForLine, workspaceName: string, attempt: number) {
  const input = { ...lead, workspaceName };
  // `attempt` makes "Try again" a new cache entry; the same attempt is never paid twice.
  return generateCached("FIRST_LINE", { attempt }, firstLinePrompt(input), { leadId: lead.id }, cleanFirstLine);
}

/** Lead page: one suggested opening sentence. Not saved until approved. */
export async function generateFirstLine(ws: string, leadId: string, attempt = 0): Promise<ActionResult<{ text: string }>> {
  const { workspace } = await requireWorkspace(ws);
  const lead = await db.lead.findFirst({ where: { id: leadId, workspaceId: workspace.id }, select: leadSelect });
  if (!lead) return fail("Lead not found.");
  const res = await firstLineFor(lead, workspace.name, Math.max(0, Math.min(attempt, 50)));
  return "error" in res ? fail(res.error) : ok({ text: res.text });
}

export type BulkLine = { leadId: string; businessName: string; current: string | null; text: string | null; error: string | null };

/** Leads table: suggestions for up to 25 selected leads, for review. Nothing is saved. */
export async function generateFirstLines(ws: string, leadIds: string[]): Promise<ActionResult<BulkLine[]>> {
  const { workspace } = await requireWorkspace(ws);
  const ids = z.array(z.string().min(1)).min(1).max(25).safeParse(leadIds);
  if (!ids.success) return fail("Select between 1 and 25 leads.");
  const leads = await db.lead.findMany({
    where: { id: { in: ids.data }, workspaceId: workspace.id },
    select: { ...leadSelect, personalLine: true },
    orderBy: { businessName: "asc" },
  });

  const out: BulkLine[] = [];
  // A few at a time: fast enough, gentle on rate limits.
  for (let i = 0; i < leads.length; i += 4) {
    const batch = leads.slice(i, i + 4);
    const results = await Promise.all(batch.map((l) => firstLineFor(l, workspace.name, 0)));
    batch.forEach((l, j) => {
      const r = results[j]!;
      out.push({
        leadId: l.id,
        businessName: l.businessName,
        current: l.personalLine,
        text: "error" in r ? null : r.text,
        error: "error" in r ? r.error : null,
      });
    });
  }
  return ok(out);
}

const approveSchema = z.array(z.object({ leadId: z.string().min(1), text: z.string().trim().min(1).max(1_000) })).min(1).max(25);

/** Saves approved (possibly edited) lines to Lead.personalLine. */
export async function approveFirstLines(ws: string, items: { leadId: string; text: string }[]): Promise<ActionResult<{ saved: number }>> {
  const { workspace } = await requireWorkspace(ws);
  const parsed = approveSchema.safeParse(items);
  if (!parsed.success) return fail("Nothing to save. Empty lines can't be approved.");
  const results = await db.$transaction(
    parsed.data.map((i) => db.lead.updateMany({ where: { id: i.leadId, workspaceId: workspace.id }, data: { personalLine: i.text } })),
  );
  revalidatePath(`/${ws}/leads`, "layout");
  return ok({ saved: results.reduce((n, r) => n + r.count, 0) });
}

/**
 * Drafts a reply to an inbound email using the workspace's email templates as the
 * source for prices, MOQ and samples. Returns text for the compose dialog; never sends.
 */
export async function draftReply(ws: string, emailId: string): Promise<ActionResult<{ subject: string; body: string }>> {
  const { workspace } = await requireWorkspace(ws);
  const email = await db.emailMessage.findFirst({
    where: { id: emailId, direction: "IN", lead: { workspaceId: workspace.id } },
    select: { id: true, subject: true, bodyText: true, lead: { select: { id: true, businessName: true, contactPerson: true, productInterest: true } } },
  });
  if (!email?.lead) return fail("Email not found.");
  const templates = await db.emailTemplate.findMany({
    where: { workspaceId: workspace.id, archived: false },
    select: { name: true, body: true },
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });

  const prompt = replyDraftPrompt({
    workspaceName: workspace.name,
    lead: email.lead,
    inbound: { subject: email.subject, text: email.bodyText },
    templates,
  });
  const res = await generateCached("REPLY_DRAFT", null, prompt, { leadId: email.lead.id, emailMessageId: email.id }, cleanReplyDraft);
  if ("error" in res) return fail(res.error);
  return ok({ subject: replySubject(email.subject), body: res.text });
}
