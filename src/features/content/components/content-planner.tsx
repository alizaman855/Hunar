"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Film, Image as ImageIcon, Images, Plus, Square } from "lucide-react";
import type { PostStatus, PostType } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { calendarDays, POST_STATUS_LABEL, POST_TYPE_LABEL, shiftAnchor, type CalendarView } from "@/features/content/model";
import type { PostRow } from "@/features/content/queries";
import { PostDialog, type WorkspaceOption } from "@/features/content/components/post-dialog";
import { ImportContentDialog } from "@/features/content/components/import-content-dialog";

const STATUS_CLASS: Record<PostStatus, string> = {
  IDEA: "border-dashed bg-muted/40 text-muted-foreground",
  READY: "border-tone-ink/30 bg-tone-ink-soft",
  POSTED: "border-tone-olive/30 bg-tone-olive-soft",
};
const TYPE_ICON: Record<PostType, typeof ImageIcon> = { IMAGE: ImageIcon, CAROUSEL: Images, REEL: Film, STORY: Square };
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type Props = {
  ws: string;
  view: CalendarView;
  anchor: string;
  today: string;
  posts: PostRow[];
  unscheduled: PostRow[];
  workspaces: WorkspaceOption[];
  aiEnabled: boolean;
};

export function ContentPlanner({ ws, view, anchor, today, posts, unscheduled, workspaces, aiEnabled }: Props) {
  const [editing, setEditing] = useState<{ post: PostRow | null; date: string } | null>(null);
  const multi = workspaces.length > 1;
  const href = (v: CalendarView, a = anchor) => `/${ws}/content?view=${v}&date=${a}`;
  const title =
    view === "list"
      ? "All posts"
      : view === "month"
        ? new Date(`${anchor.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })
        : `Week of ${new Date(`${calendarDays("week", anchor)[0]}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`;

  const chip = (p: PostRow, compact: boolean) => {
    const Icon = TYPE_ICON[p.type];
    return (
      <button
        key={p.id}
        type="button"
        onClick={() => setEditing({ post: p, date: p.date })}
        className={cn("flex w-full items-center gap-1 rounded border px-1.5 py-0.5 text-left text-xs hover:border-gold", STATUS_CLASS[p.status])}
        title={`${POST_TYPE_LABEL[p.type]} · ${POST_STATUS_LABEL[p.status]}${p.product ? ` · ${p.product}` : ""}`}
      >
        {multi && <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: p.workspace.color }} />}
        <Icon className="size-3 shrink-0" aria-label={POST_TYPE_LABEL[p.type]} />
        <span className={cn("truncate", compact && "max-sm:hidden")}>{p.product || p.caption || POST_TYPE_LABEL[p.type]}</span>
      </button>
    );
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {view !== "list" && (
          <>
            <Button asChild size="icon" variant="outline" className="size-8" aria-label="Previous">
              <Link href={href(view, shiftAnchor(view, anchor, -1))}>
                <ChevronLeft className="size-4" />
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href={href(view, today)}>Today</Link>
            </Button>
            <Button asChild size="icon" variant="outline" className="size-8" aria-label="Next">
              <Link href={href(view, shiftAnchor(view, anchor, 1))}>
                <ChevronRight className="size-4" />
              </Link>
            </Button>
          </>
        )}
        <h2 className="type-section-title mr-auto ml-1">{title}</h2>
        <div role="tablist" className="inline-flex rounded-md bg-muted p-0.5 text-sm">
          {(["month", "week", "list"] as const).map((v) => (
            <Link
              key={v}
              role="tab"
              aria-selected={view === v}
              href={href(v)}
              className={cn("rounded px-2.5 py-1 capitalize", view === v ? "bg-background font-medium shadow-xs" : "text-muted-foreground hover:text-foreground")}
            >
              {v}
            </Link>
          ))}
        </div>
        <ImportContentDialog ws={ws} />
        <Button size="sm" onClick={() => setEditing({ post: null, date: view === "list" ? today : anchor })}>
          <Plus className="size-4" /> New post
        </Button>
      </div>

      {view === "list" ? (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Date</TableHead>
                {multi && <TableHead className="text-xs">Page</TableHead>}
                <TableHead className="text-xs">Type</TableHead>
                <TableHead className="text-xs">Product / caption</TableHead>
                <TableHead className="text-xs">Status</TableHead>
                <TableHead className="text-right text-xs">Likes</TableHead>
                <TableHead className="text-right text-xs">Comments</TableHead>
                <TableHead className="text-right text-xs">DMs</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {posts.map((p) => (
                <TableRow key={p.id} className="cursor-pointer" onClick={() => setEditing({ post: p, date: p.date })}>
                  <TableCell className={cn("text-xs whitespace-nowrap tabular-nums", p.date === today && "font-semibold text-gold")}>{p.date || "No date"}</TableCell>
                  {multi && <TableCell className="text-xs">@{p.workspace.handle}</TableCell>}
                  <TableCell className="text-xs">{POST_TYPE_LABEL[p.type]}</TableCell>
                  <TableCell className="max-w-md">
                    <p className="truncate text-sm font-medium">{p.product || "—"}</p>
                    {p.caption && <p className="truncate text-xs text-muted-foreground">{p.caption}</p>}
                  </TableCell>
                  <TableCell>
                    <span className={cn("rounded border px-1.5 py-0.5 text-xs", STATUS_CLASS[p.status])}>{POST_STATUS_LABEL[p.status]}</span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{p.likes}</TableCell>
                  <TableCell className="text-right tabular-nums">{p.comments}</TableCell>
                  <TableCell className="text-right tabular-nums">{p.dmsReceived}</TableCell>
                </TableRow>
              ))}
              {posts.length === 0 && (
                <TableRow>
                  <TableCell colSpan={multi ? 8 : 7} className="h-24 text-center text-sm text-muted-foreground">
                    No posts yet. Use “New post” or import your Content Plan.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_14rem]">
          <div className="overflow-hidden rounded-lg border bg-card">
            <div className="grid grid-cols-7 border-b bg-muted/40 text-center text-xs font-medium text-muted-foreground">
              {WEEKDAYS.map((d) => (
                <div key={d} className="py-1.5">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {calendarDays(view, anchor).map((day) => {
                const items = posts.filter((p) => p.date === day);
                const outside = view === "month" && day.slice(0, 7) !== anchor.slice(0, 7);
                return (
                  <div
                    key={day}
                    className={cn("group flex flex-col gap-1 border-r border-b p-1 last:border-r-0 nth-[7n]:border-r-0", view === "week" ? "min-h-64" : "min-h-24", outside && "bg-muted/30")}
                  >
                    <div className="flex items-center justify-between">
                      <span className={cn("text-xs tabular-nums", outside && "text-muted-foreground", day === today && "rounded bg-gold px-1 font-semibold text-white")}>
                        {Number(day.slice(8))}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditing({ post: null, date: day })}
                        className="rounded p-0.5 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100"
                        aria-label={`New post on ${day}`}
                      >
                        <Plus className="size-3" />
                      </button>
                    </div>
                    {items.map((p) => chip(p, view === "month"))}
                  </div>
                );
              })}
            </div>
          </div>
          <Card>
            <CardContent className="grid gap-2">
              <p className="text-sm font-medium">Ideas without a date</p>
              {unscheduled.length ? unscheduled.map((p) => chip(p, false)) : <p className="text-xs text-muted-foreground">None.</p>}
            </CardContent>
          </Card>
        </div>
      )}

      {editing && (
        <PostDialog
          key={editing.post?.id ?? `new-${editing.date}`}
          ws={ws}
          post={editing.post}
          defaultDate={editing.date}
          defaultWorkspaceId={workspaces.length === 1 ? workspaces[0]!.id : ""}
          workspaces={workspaces}
          aiEnabled={aiEnabled}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
