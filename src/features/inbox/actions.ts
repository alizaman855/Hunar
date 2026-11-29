"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/action";
import { db } from "@/server/db";
import { listWorkspaces, requireUser, requireWorkspace } from "@/server/auth/guards";
import { isAutoReply, isOptOut } from "@/server/inbox/classify";
import { applyReplyEffects } from "@/server/inbox/process";
import { websiteDomain } from "@/features/leads/normalize";

const revalidateAll = () => revalidatePath("/", "layout");

/** Marks a lead's replies as handled in the CRM (clears the notification). */
export async function markRepliesRead(ws: string, leadId: string): Promise<ActionResult> {
  const { workspace } = await requireWorkspace(ws);
  await db.emailMessage.updateMany({
    where: { leadId, workspaceId: workspace.id, direction: "IN", readAt: null },
    data: { readAt: new Date() },
  });
  revalidateAll();
  return ok(undefined);
}

export async function markAllRepliesRead(): Promise<ActionResult> {
  await requireUser();
  await db.emailMessage.updateMany({ where: { direction: "IN", leadId: { not: null }, readAt: null }, data: { readAt: new Date() } });
  revalidateAll();
  return ok(undefined);
}

async function linkTo(emailId: string, leadId: string) {
  const email = await db.emailMessage.findFirst({ where: { id: emailId, direction: "IN", leadId: null } });
  if (!email) return fail("This email was already linked or removed.");
  const lead = await db.lead.findUnique({ where: { id: leadId }, include: { workspace: true } });
  if (!lead || lead.workspace.archived) return fail("Lead not found.");

  const mail = {
    text: email.bodyText,
    subject: email.subject,
    headers: {} as Record<string, string>,
  };
  const auto = isAutoReply(mail);
  await db.$transaction(async (tx) => {
    await tx.emailMessage.update({
      where: { id: email.id },
      data: { leadId: lead.id, workspaceId: lead.workspaceId, linkedAt: new Date(), readAt: auto ? new Date() : null },
    });
    if (!auto) await applyReplyEffects(tx, lead, { text: email.bodyText, subject: email.subject, emailId: email.id }, isOptOut(mail));
  });
  revalidateAll();
  return ok({ leadId: lead.id, wsSlug: lead.workspace.slug });
}

/** Links an unassigned email to an existing lead and applies the normal reply effects. */
export async function linkInboundToLead(emailId: string, leadId: string): Promise<ActionResult<{ leadId: string; wsSlug: string }>> {
  await requireUser();
  return linkTo(emailId, leadId);
}

const createSchema = z.object({
  workspaceId: z.string().min(1),
  businessName: z.string().trim().min(1, "Business name is required").max(200),
  contactPerson: z.string().trim().max(120).optional(),
});

/** Creates a lead from an unassigned email's sender, then links the email to it. */
export async function createLeadFromInbound(
  emailId: string,
  input: z.infer<typeof createSchema>,
): Promise<ActionResult<{ leadId: string; wsSlug: string }>> {
  await requireUser();
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input.");
  const workspaces = await listWorkspaces();
  if (!workspaces.some((w) => w.id === parsed.data.workspaceId)) return fail("Unknown workspace.");

  const email = await db.emailMessage.findFirst({ where: { id: emailId, direction: "IN", leadId: null } });
  if (!email) return fail("This email was already linked or removed.");
  const address = email.fromEmail.toLowerCase();
  const domain = address.split("@")[1] ?? null;
  const freeMail = /^(gmail|googlemail|yahoo|hotmail|outlook|live|icloud|aol|proton(mail)?)\./i.test(domain ?? "");

  const lead = await db.lead.create({
    data: {
      workspaceId: parsed.data.workspaceId,
      businessName: parsed.data.businessName,
      contactPerson: parsed.data.contactPerson || email.fromName || null,
      email: address,
      ...(domain && !freeMail ? { website: `https://${domain}`, websiteDomain: websiteDomain(domain) } : {}),
      source: "OTHER",
      primaryChannel: "EMAIL",
      notes: `Created from an inbound email: “${email.subject}”`,
    },
  });
  return linkTo(email.id, lead.id);
}

/** Hides an unassigned email (e.g. not business-related). */
export async function dismissInbound(emailId: string): Promise<ActionResult> {
  await requireUser();
  await db.emailMessage.updateMany({ where: { id: emailId, direction: "IN", leadId: null }, data: { readAt: new Date() } });
  revalidateAll();
  return ok(undefined);
}
