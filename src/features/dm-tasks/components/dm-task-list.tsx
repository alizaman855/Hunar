"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AlertTriangle, Check, Copy, ExternalLink, Loader2, SkipForward } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { renderTemplate } from "@/features/email/render";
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
              "rounded-md border bg-card px-3 py-1.5 text-sm tabular-nums",
              c.sent >= c.limit && "border-destructive/50 bg-destructive/10 font-medium text-destructive",
            )}
          >
            {counters.length > 1 && <span className="mr-1.5 text-muted-foreground">@{c.handle}</span>}
            {c.sent} of {c.limit} DMs today
          </div>
        ))}
      </div>

      {atLimit.length > 0 && (
        <div role="alert" className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p>
            Daily DM limit reached for {atLimit.map((c) => `@${c.handle}`).join(", ")}. Instagram may restrict accounts that send too many
            DMs. Better to stop for today; the rest stays here.
          </p>
        </div>
      )}

      {tasks.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No DM tasks due. They appear here from sequence DM steps, or via “Add DM task” on a lead.
          </CardContent>
        </Card>
      ) : (
        tasks.map((t) => (
          <TaskCard key={t.id} ws={ws} task={t} tz={tz} showWorkspace={counters.length > 1} templates={templates.filter((x) => x.workspaceId === t.workspace.id)} />
        ))
      )}
    </div>
  );
}

function TaskCard({ ws, task, tz, showWorkspace, templates }: { ws: string; task: DueDmTask; tz: string; showWorkspace: boolean; templates: Template[] }) {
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
    <Card>
      <CardContent className="grid gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Link href={`/${task.workspace.slug}/leads/${task.lead.id}`} className="font-medium hover:text-gold hover:underline">
            {task.lead.businessName}
          </Link>
          {handle ? (
            <a href={`https://instagram.com/${handle}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-gold hover:underline">
              @{handle} <ExternalLink className="size-3" />
            </a>
          ) : (
            <span className="text-sm text-destructive">No Instagram handle on this lead</span>
          )}
          {showWorkspace && <Badge variant="outline">@{task.workspace.handle}</Badge>}
          {task.sequence && <Badge variant="secondary">{task.sequence}</Badge>}
          <span className={cn("ml-auto text-xs", due?.overdue ? "font-medium text-destructive" : "text-muted-foreground")}>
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
          <div className="ml-auto flex gap-2">
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => act(() => skipDmTask(ws, task.id), "Skipped")}>
              <SkipForward className="size-4" /> Skip
            </Button>
            <Button size="sm" disabled={pending} onClick={() => act(() => markDmSent(ws, task.id, message), "DM logged")}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Mark as sent
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
