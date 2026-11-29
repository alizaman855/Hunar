import "server-only";
import type { PostStatus, Workspace } from "@prisma/client";
import { db } from "@/server/db";
import { toDateInputValue } from "@/lib/dates";

/** Posts for the calendar/list, with dates as yyyy-mm-dd in the business timezone. */
export async function listPosts(workspaces: Workspace[], tz: string, opts: { from?: Date; to?: Date; status?: PostStatus }) {
  const byId = new Map(workspaces.map((w) => [w.id, w]));
  const rows = await db.contentPost.findMany({
    where: {
      workspaceId: { in: [...byId.keys()] },
      ...(opts.from || opts.to ? { scheduledFor: { ...(opts.from ? { gte: opts.from } : {}), ...(opts.to ? { lt: opts.to } : {}) } } : {}),
      ...(opts.status ? { status: opts.status } : {}),
    },
    orderBy: [{ scheduledFor: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
    take: 1000,
  });
  return rows.map((p) => {
    const w = byId.get(p.workspaceId)!;
    return {
      id: p.id,
      date: toDateInputValue(p.scheduledFor, tz),
      postedAt: p.postedAt?.toISOString() ?? null,
      workspace: { id: w.id, handle: w.handle, slug: w.slug, color: w.color },
      type: p.type,
      product: p.product,
      caption: p.caption,
      hashtags: p.hashtags,
      status: p.status,
      likes: p.likes,
      comments: p.comments,
      dmsReceived: p.dmsReceived,
      mediaUrls: p.mediaUrls,
      notes: p.notes,
    };
  });
}
export type PostRow = Awaited<ReturnType<typeof listPosts>>[number];

/** Ideas without a date (shown beside the calendar). */
export async function listUnscheduled(workspaces: Workspace[], tz: string) {
  return (await listPosts(workspaces, tz, {})).filter((p) => !p.date);
}
