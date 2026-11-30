"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink, Loader2, MessageCircle, SkipForward } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { renderTemplate } from "@/features/email/render";
import { EmptyState } from "@/features/email/components/empty-state";
import { markDmSent, skipDmTask } from "@/features/dm-tasks/actions";
import type { DueDmTask } from "@/features/dm-tasks/queries";
import { formatDate, relativeDue } from "@/lib/format";
import { cn } from "@/lib/utils";

export type DmCounter = { id: string; handle: string; sent: number; limit: number };
type Template = { id: string; name: string; body: string; workspaceId: string };

type Props = { ws: string; tasks: DueDmTask[]; counters: DmCounter[]; templates: Template[]; tz: string };

export function DmTaskList({ ws, tasks, counters, templates, tz }: Props) {
  const atLimit = counters.filter((c) => c.sent >= c.limit);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        {counters.map((c) => (
          <div
            key={c.id}
            className={cn(
              "rounded-md border border-border bg-card px-3 py-1.5 text-sm tabular-nums",
              c.sent >= c.limit && "font-medium text-destructive",
            )}
          >
            {counters.length > 1 && <span className="mr-1.5 text-muted-foreground">@{c.handle}</span>}
            {c.sent} of {c.limit} DMs today
          </div>
        ))}
      </div>

      {atLimit.length > 0 && (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-border bg-card p-3 text-sm">
          <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-status-lost" />
          <p>
            Daily DM limit reached for {atLimit.map((c) => `@${c.handle}`).join(", ")}. Instagram may restrict accounts that send too many
            DMs. Better to stop for today; the rest stays here.
          </p>
        </div>
      )}

      {tasks.length === 0 ? (
        <EmptyState
          icon={MessageCircle}
          title="No DM tasks due"
          description="They appear here from sequence DM steps, or via “Add DM task” on a lead."
        />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {tasks.map((t) => (
            <TaskRow
              key={t.id}
              ws={ws}
              task={t}
              tz={tz}
              showWorkspace={counters.length > 1}
              templates={templates.filter((x) => x.workspaceId === t.workspace.id)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function TaskRow({ ws, task, tz, showWorkspace, templates }: { ws: string; task: DueDmTask; tz: string; showWorkspace: boolean; templates: Template[] }) {
  const [message, setMessage] = useState(task.message ?? "");
  const [pending, start] = useTransition();
  const due = relativeDue(task.dueAt, tz);
  const handle = task.lead.instagram;

  const applyTemplate = (id: string) => {
    const t = templates.find((x) => x.id === id);
    if (t) setMessage(renderTemplate({ subject: "-", body: t.body }, task.vars).body);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      toast.success("Message copied");
    } catch {
      toast.error("Couldn't copy. Select the text and copy it manually.");
    }
  };

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) return void toast.error(res.error);
      toast.success(done);
    });

  return (
    <li className="grid gap-2 px-4 py-3 transition-colors hover:bg-raised">
      <div className="flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1">
        <Link href={`/${task.workspace.slug}/leads/${task.lead.id}`} className="font-medium hover:text-gold hover:underline">
          {task.lead.businessName}
        </Link>
        {handle ? (
          <a href={`https://instagram.com/${handle}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-gold hover:underline">
            @{handle} <ExternalLink className="size-3.5" aria-hidden />
          </a>
        ) : (
          <span className="text-sm text-destructive">No Instagram handle on this lead</span>
        )}
        {showWorkspace && <Badge variant="outline">@{task.workspace.handle}</Badge>}
        {task.sequence && <Badge variant="outline">{task.sequence}</Badge>}
        <span className={cn("ml-auto text-xs tabular-nums", due?.overdue ? "font-medium text-destructive" : "text-muted-foreground")}>
          Due {formatDate(task.dueAt, tz)}
          {due?.overdue ? ` · ${due.label}` : ""}
        </span>
      </div>

      <Textarea
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        rows={Math.min(8, Math.max(3, message.split("\n").length + 1))}
        placeholder={templates.length ? "Pick a DM template or write the message…" : "Write the message…"}
        aria-label={`Message to ${task.lead.businessName}`}
        className="bg-background"
      />

      <div className="flex flex-wrap items-center gap-2">
        {templates.length > 0 && (
          <Select onValueChange={applyTemplate}>
            <SelectTrigger size="sm" className="w-48">
              <SelectValue placeholder="Use template" />
            </SelectTrigger>
            <SelectContent>
              {templates.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Button size="sm" variant="outline" onClick={copy} disabled={!message.trim()}>
          <Copy className="size-4" /> Copy
        </Button>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => act(() => skipDmTask(ws, task.id), "Skipped")}>
            <SkipForward className="size-4" /> Skip
          </Button>
          <Button size="sm" disabled={pending} onClick={() => act(() => markDmSent(ws, task.id, message), "DM logged")}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Mark as sent
          </Button>
        </div>
      </div>
    </li>
  );
}
