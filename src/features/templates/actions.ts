"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { fail, ok, type ActionResult } from "@/lib/action";
import { db } from "@/server/db";
import { requireWorkspace } from "@/server/auth/guards";
import { templateSchema, type TemplateInput } from "@/features/templates/schemas";

const revalidate = (ws: string, id?: string) => {
  revalidatePath(`/${ws}/outreach/templates`);
  if (id) revalidatePath(`/${ws}/outreach/templates/${id}`);
};

const duplicateName = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

export async function createTemplate(ws: string, input: TemplateInput): Promise<ActionResult<{ id: string }>> {
  const { workspace } = await requireWorkspace(ws);
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", z.flattenError(parsed.error).fieldErrors);
  try {
    const t = await db.emailTemplate.create({ data: { ...parsed.data, workspaceId: workspace.id } });
    revalidate(ws);
    return ok({ id: t.id });
  } catch (e) {
    if (duplicateName(e)) return fail("A template with this name already exists.", { name: ["Name already used"] });
    throw e;
  }
}

export async function updateTemplate(ws: string, id: string, input: TemplateInput): Promise<ActionResult> {
  const { workspace } = await requireWorkspace(ws);
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", z.flattenError(parsed.error).fieldErrors);
  try {
    const { count } = await db.emailTemplate.updateMany({ where: { id, workspaceId: workspace.id }, data: parsed.data });
    if (!count) return fail("Template not found.");
  } catch (e) {
    if (duplicateName(e)) return fail("A template with this name already exists.", { name: ["Name already used"] });
    throw e;
  }
  revalidate(ws, id);
  return ok(undefined);
}

/** Archive hides a template from pickers; history and sequence steps keep working. */
export async function setTemplateArchived(ws: string, id: string, archived: boolean): Promise<ActionResult> {
  const { workspace } = await requireWorkspace(ws);
  const { count } = await db.emailTemplate.updateMany({ where: { id, workspaceId: workspace.id }, data: { archived } });
  if (!count) return fail("Template not found.");
  revalidate(ws, id);
  return ok(undefined);
}
