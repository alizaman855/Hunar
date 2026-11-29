"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/action";
import { parseDateText, zonedMidnight } from "@/lib/dates";
import { db } from "@/server/db";
import { getWorkspaceContext } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { generateCached } from "@/server/ai";
import { deletePostUploads, deleteUpload } from "@/server/uploads";
import { parseSpreadsheet } from "@/features/leads/import/parse";
import { matchWorkspaceByName } from "@/features/leads/import/mapping";
import { detectContentHeader, parseContentRow, parseHashtags, POST_STATUSES, POST_TYPES, type ContentRow } from "@/features/content/model";
import { captionPrompt, cleanCaption } from "@/features/content/prompts";

function revalidate(ws: string) {
  revalidatePath(`/${ws}/content`);
  revalidatePath(`/all/content`);
  revalidatePath(`/${ws}/dashboard`);
}

/** Workspaces the `[ws]` segment covers; "all" = every workspace. */
async function scope(ws: string) {
  const ctx = await getWorkspaceContext(ws);
  return { ctx, workspaces: ctx.workspace ? [ctx.workspace] : ctx.workspaces };
}

const count = z.number().int().min(0).max(100_000_000);
const postSchema = z.object({
  workspaceId: z.string().min(1),
  date: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal("")]),
  type: z.enum(POST_TYPES),
  product: z.string().trim().max(200),
  caption: z.string().max(5_000),
  hashtags: z.string().max(3_000),
  status: z.enum(POST_STATUSES),
  likes: count,
  comments: count,
  dmsReceived: count,
  notes: z.string().max(5_000),
});
export type PostInput = z.infer<typeof postSchema>;

export async function savePost(ws: string, id: string | null, input: PostInput): Promise<ActionResult<{ id: string }>> {
  const { workspaces } = await scope(ws);
  const parsed = postSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", z.flattenError(parsed.error).fieldErrors);
  const d = parsed.data;
  if (!workspaces.some((w) => w.id === d.workspaceId)) return fail("Choose a page.");
  const day = d.date ? parseDateText(d.date) : null;
  const scheduledFor = day ? zonedMidnight(day, await getBusinessTimezone()) : null;

  const existing = id ? await db.contentPost.findFirst({ where: { id, workspaceId: { in: workspaces.map((w) => w.id) } } }) : null;
  if (id && !existing) return fail("Post not found.");
  const data = {
    workspaceId: d.workspaceId,
    scheduledFor,
    type: d.type,
    product: d.product || null,
    caption: d.caption.trim() || null,
    hashtags: parseHashtags(d.hashtags),
    status: d.status,
    // Posted keeps its first posted time; leaving Posted clears it.
    postedAt: d.status === "POSTED" ? (existing?.postedAt ?? new Date()) : null,
    likes: d.likes,
    comments: d.comments,
    dmsReceived: d.dmsReceived,
    notes: d.notes.trim() || null,
  };
  const post = existing ? await db.contentPost.update({ where: { id: existing.id }, data }) : await db.contentPost.create({ data });
  revalidate(ws);
  return ok({ id: post.id });
}

/** "Mark as posted": status Posted + postedAt now. Likes/comments/DMs can be filled in later. */
export async function markPosted(ws: string, id: string): Promise<ActionResult> {
  const { workspaces } = await scope(ws);
  const { count: n } = await db.contentPost.updateMany({
    where: { id, workspaceId: { in: workspaces.map((w) => w.id) }, status: { not: "POSTED" } },
    data: { status: "POSTED", postedAt: new Date() },
  });
  if (!n) return fail("Post not found or already posted.");
  revalidate(ws);
  return ok(undefined);
}

export async function deletePost(ws: string, id: string): Promise<ActionResult> {
  const { workspaces } = await scope(ws);
  const { count: n } = await db.contentPost.deleteMany({ where: { id, workspaceId: { in: workspaces.map((w) => w.id) } } });
  if (!n) return fail("Post not found.");
  await deletePostUploads(id);
  revalidate(ws);
  return ok(undefined);
}

export async function removeMedia(ws: string, id: string, url: string): Promise<ActionResult> {
  const { workspaces } = await scope(ws);
  const post = await db.contentPost.findFirst({ where: { id, workspaceId: { in: workspaces.map((w) => w.id) } }, select: { mediaUrls: true } });
  if (!post || !post.mediaUrls.includes(url)) return fail("File not found.");
  await db.contentPost.update({ where: { id }, data: { mediaUrls: post.mediaUrls.filter((u) => u !== url) } });
  await deleteUpload(url);
  revalidate(ws);
  return ok(undefined);
}

/** Optional AI caption from page, type, product and notes. Cached like the other AI helpers. */
export async function writeCaption(
  ws: string,
  input: { workspaceId: string; type: PostInput["type"]; product: string; notes: string; attempt?: number },
): Promise<ActionResult<{ caption: string; hashtags: string }>> {
  const { workspaces } = await scope(ws);
  const w = workspaces.find((x) => x.id === input.workspaceId);
  if (!w) return fail("Choose a page.");
  if (!input.product.trim() && !input.notes.trim()) return fail("Add a product or some notes first, so the caption has something to say.");
  const prompt = captionPrompt({ page: w.handle, description: w.description, type: input.type, product: input.product, notes: input.notes });
  const res = await generateCached("CAPTION", { attempt: input.attempt ?? 0 }, prompt, {}, (s) => s.trim());
  if ("error" in res) return fail(res.error);
  return ok(cleanCaption(res.text));
}

// ── Import the tracker's "Content Plan" tab ──

export type ImportRow = Omit<ContentRow, "date" | "page"> & { date: string; pageLabel: string | null; workspaceId: string | null; duplicate: boolean };
export type ContentImportResult = { sheet: string | null; rows: ImportRow[]; created?: number; skipped?: number };

const fmt = (d: ContentRow["date"]) => (d ? `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}` : "");

/**
 * formData: file (+ commit=1 to save). Reads the "Content Plan" tab (or the first tab
 * that looks like one). Page → workspace by handle; empty Page → the current workspace.
 * Rows already in the planner (same page, date and caption/product) are skipped.
 */
export async function importContentPlan(ws: string, formData: FormData): Promise<ActionResult<ContentImportResult>> {
  const { ctx, workspaces } = await scope(ws);
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("Choose a spreadsheet.");
  if (file.size > 10 * 1024 * 1024) return fail("The file is larger than 10 MB.");

  let sheets;
  try {
    sheets = parseSpreadsheet(await file.arrayBuffer(), file.name);
  } catch {
    return fail("Couldn't read this file. Use .xlsx, .xls, .ods or .csv.");
  }
  const ordered = [...sheets].sort((a, b) => Number(/content\s*plan/i.test(b.name)) - Number(/content\s*plan/i.test(a.name)));
  const sheet = ordered.find((s) => detectContentHeader(s.rows));
  if (!sheet) return fail("No Content Plan tab found (needs columns like Date, Page, Post Type, Caption).");
  const header = detectContentHeader(sheet.rows)!;

  const tz = await getBusinessTimezone();
  const parsed = sheet.rows
    .slice(header.index + 1)
    .map((cells, i) => parseContentRow(cells, header.columns, header.index + i + 2))
    .filter((r): r is ContentRow => r !== null);

  const existing = await db.contentPost.findMany({
    where: { workspaceId: { in: workspaces.map((w) => w.id) } },
    select: { workspaceId: true, scheduledFor: true, caption: true, product: true },
  });
  const key = (wsId: string, date: Date | null, caption: string | null, product: string | null) =>
    `${wsId}|${date?.getTime() ?? ""}|${(caption ?? "").trim().toLowerCase() || (product ?? "").trim().toLowerCase()}`;
  const seen = new Set(existing.map((p) => key(p.workspaceId, p.scheduledFor, p.caption, p.product)));

  const rows: ImportRow[] = parsed.map((r) => {
    const w = r.page ? matchWorkspaceByName(r.page, workspaces) : ctx.workspace;
    const warnings = [...r.warnings];
    if (!w) warnings.push(r.page ? `Unknown page "${r.page}" — skipped` : "No page — pick a workspace (not All) to import rows without a page");
    const scheduledFor = r.date ? zonedMidnight(r.date, tz) : null;
    const k = w ? key(w.id, scheduledFor, r.caption, r.product) : "";
    const duplicate = Boolean(w && seen.has(k));
    if (w) seen.add(k); // duplicates inside the file too
    return { ...r, date: fmt(r.date), pageLabel: r.page, workspaceId: w?.id ?? null, duplicate, warnings };
  });

  if (formData.get("commit") !== "1") return ok({ sheet: sheet.name, rows });

  const toCreate = rows.filter((r) => r.workspaceId && !r.duplicate);
  await db.contentPost.createMany({
    data: toCreate.map((r) => {
      const day = r.date ? parseDateText(r.date) : null;
      return {
        workspaceId: r.workspaceId!,
        scheduledFor: day ? zonedMidnight(day, tz) : null,
        type: r.type,
        product: r.product,
        caption: r.caption,
        hashtags: r.hashtags,
        status: r.status,
        postedAt: r.status === "POSTED" ? (day ? zonedMidnight(day, tz) : new Date()) : null,
        likes: r.likes,
        comments: r.comments,
        dmsReceived: r.dms,
        notes: r.notes,
      };
    }),
  });
  revalidate(ws);
  return ok({ sheet: sheet.name, rows, created: toCreate.length, skipped: rows.length - toCreate.length });
}
