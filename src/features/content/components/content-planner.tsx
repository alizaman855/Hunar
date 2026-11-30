"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Film, Image as ImageIcon, Images, Plus, Square } from "lucide-react";
import type { PostStatus, PostType } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusDot } from "@/components/ui/status-dot";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { calendarDays, POST_STATUS_LABEL, POST_TYPE_LABEL, shiftAnchor, type CalendarView } from "@/features/content/model";
import type { PostRow } from "@/features/content/queries";
import { PostDialog, type WorkspaceOption } from "@/features/content/components/post-dialog";
import { ImportContentDialog } from "@/features/content/components/import-content-dialog";

// Post state = dot hue (ledger status tokens); ideas also get a dashed hairline.
const STATUS_DOT: Record<PostStatus, string> = {
  IDEA: "bg-status-not-contacted",
  READY: "bg-status-messaged",
  POSTED: "bg-status-order",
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
        className={cn(
          "flex min-h-7 w-full items-center gap-1.5 rounded-sm border border-border bg-surface px-1.5 py-1 text-left text-xs hover:bg-raised",
          p.status === "IDEA" && "border-dashed text-muted-foreground",
        )}
        title={`${POST_TYPE_LABEL[p.type]} · ${POST_STATUS_LABEL[p.status]}${p.product ? ` · ${p.product}` : ""}`}
      >
        <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", STATUS_DOT[p.status])} />
        {/* Workspace identity color comes from the database (one per Instagram page). */}
        {multi && <span aria-hidden className="size-1.5 shrink-0 rounded-[1px]" style={{ backgroundColor: p.workspace.color }} />}
        <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-label={POST_TYPE_LABEL[p.type]} />
        <span className={cn("truncate", compact && "max-sm:hidden")}>{p.product || p.caption || POST_TYPE_LABEL[p.type]}</span>
      </button>
    );
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {view !== "list" && (
          <>
            <Button asChild size="icon" variant="outline" aria-label="Previous">
              <Link href={href(view, shiftAnchor(view, anchor, -1))}>
                <ChevronLeft className="size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={href(view, today)}>Today</Link>
            </Button>
            <Button asChild size="icon" variant="outline" aria-label="Next">
              <Link href={href(view, shiftAnchor(view, anchor, 1))}>
                <ChevronRight className="size-4" />
              </Link>
            </Button>
          </>
        )}
        <h2 className="type-section-title mr-auto ml-1">{title}</h2>
        <div role="tablist" className="inline-flex h-11 rounded-md border border-border bg-surface p-0.5 text-sm md:h-9">
          {(["month", "week", "list"] as const).map((v) => (
            <Link
              key={v}
              role="tab"
              aria-selected={view === v}
              href={href(v)}
              className={cn(
                "inline-flex items-center rounded-sm px-3 capitalize",
                view === v ? "bg-raised font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {v}
            </Link>
          ))}
        </div>
        <ImportContentDialog ws={ws} />
        <Button onClick={() => setEditing({ post: null, date: view === "list" ? today : anchor })}>
          <Plus className="size-4" /> New post
        </Button>
      </div>

      {view === "list" ? (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                {multi && <TableHead>Page</TableHead>}
                <TableHead>Type</TableHead>
                <TableHead>Product / caption</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Likes</TableHead>
                <TableHead className="text-right">Comments</TableHead>
                <TableHead className="text-right">DMs</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {posts.map((p) => (
                <TableRow key={p.id} className="cursor-pointer" onClick={() => setEditing({ post: p, date: p.date })}>
                  <TableCell className={cn("whitespace-nowrap tabular-nums", p.date === today && "font-semibold text-gold")}>{p.date || "No date"}</TableCell>
                  {multi && <TableCell className="text-muted-foreground">@{p.workspace.handle}</TableCell>}
                  <TableCell className="text-muted-foreground">{POST_TYPE_LABEL[p.type]}</TableCell>
                  <TableCell className="max-w-md">
                    <p className="truncate font-medium">{p.product || "—"}</p>
                    {p.caption && <p className="truncate text-xs text-muted-foreground">{p.caption}</p>}
                  </TableCell>
                  <TableCell>
                    <StatusDot dotClassName={STATUS_DOT[p.status]}>{POST_STATUS_LABEL[p.status]}</StatusDot>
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
            <div className="grid grid-cols-7 border-b border-border text-center">
              {WEEKDAYS.map((d) => (
                <div key={d} className="type-label py-2">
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
                    className={cn(
                      "group flex min-w-0 flex-col gap-1 border-r border-b border-border p-1 last:border-r-0 nth-[7n]:border-r-0",
                      view === "week" ? "min-h-64" : "min-h-24",
                      outside && "bg-background",
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          "px-1 text-xs tabular-nums",
                          outside && "text-subtle",
                          day === today && "rounded-sm bg-gold-fill font-semibold text-primary-foreground",
                        )}
                      >
                        {Number(day.slice(8))}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditing({ post: null, date: day })}
                        className="rounded-sm p-0.5 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100 max-md:opacity-100"
                        aria-label={`New post on ${day}`}
                      >
                        <Plus className="size-3.5" />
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
              <p className="type-label">Ideas without a date</p>
              {unscheduled.length ? unscheduled.map((p) => chip(p, false)) : <p className="text-[13px] text-subtle">None.</p>}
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
