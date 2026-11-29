"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Loader2, Send, X } from "lucide-react";
import { toast } from "sonner";
import type { EmailStatus } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { cancelQueuedEmail, sendQueuedEmail } from "@/features/email/actions";
import type { EmailLogRow } from "@/features/email/queries";

const STATUS_CLASS: Record<EmailStatus, string> = {
  QUEUED: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  SENDING: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  SENT: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  FAILED: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  BOUNCED: "bg-orange-500/15 text-orange-800 dark:text-orange-300",
  RECEIVED: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
};
const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

type Props = {
  rows: EmailLogRow[];
  tz: string;
  showWorkspace: boolean;
  workspaces: { slug: string; handle: string }[];
};

const ALL = "__all";

export function EmailLog({ rows, tz, showWorkspace, workspaces }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = rows.find((r) => r.id === openId) ?? null;

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value === ALL) next.delete(key);
    else next.set(key, value);
    router.replace(`${pathname}${next.toString() ? `?${next}` : ""}`, { scroll: false });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {showWorkspace && (
          <Select value={params.get("workspace") ?? ALL} onValueChange={(v) => setParam("workspace", v)}>
            <SelectTrigger className="h-8 w-48" aria-label="Workspace">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All workspaces</SelectItem>
              {workspaces.map((w) => (
                <SelectItem key={w.slug} value={w.slug}>
                  @{w.handle}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Select value={params.get("status") ?? ALL} onValueChange={(v) => setParam("status", v)}>
          <SelectTrigger className="h-8 w-40" aria-label="Status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Any status</SelectItem>
            {(["QUEUED", "SENDING", "SENT", "FAILED", "BOUNCED"] as const).map((s) => (
              <SelectItem key={s} value={s}>
                {label(s)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={params.get("kind") ?? ALL} onValueChange={(v) => setParam("kind", v)}>
          <SelectTrigger className="h-8 w-44" aria-label="Type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Outreach + tests</SelectItem>
            <SelectItem value="outreach">Outreach only</SelectItem>
            <SelectItem value="test">Tests only</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs">When</TableHead>
              {showWorkspace && <TableHead className="text-xs">Page</TableHead>}
              <TableHead className="text-xs">To</TableHead>
              <TableHead className="text-xs">Subject</TableHead>
              <TableHead className="text-xs">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} className="cursor-pointer" onClick={() => setOpenId(r.id)}>
                <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                  {formatDateTime(r.sentAt ?? r.scheduledFor ?? r.createdAt, tz)}
                </TableCell>
                {showWorkspace && <TableCell className="text-xs whitespace-nowrap">@{r.workspace?.handle ?? "—"}</TableCell>}
                <TableCell className="max-w-56">
                  <div className="truncate text-sm">{r.lead?.businessName ?? (r.isTest ? "Test to myself" : r.toEmail)}</div>
                  <div className="truncate text-xs text-muted-foreground">{r.toEmail}</div>
                </TableCell>
                <TableCell className="max-w-md">
                  <button type="button" className="block max-w-full truncate text-left text-sm hover:text-gold hover:underline">
                    {r.subject}
                  </button>
                  {r.error && <div className="truncate text-xs text-destructive">{r.error}</div>}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", STATUS_CLASS[r.status])}>{label(r.status)}</span>
                    {r.isTest && <Badge variant="outline">Test</Badge>}
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={showWorkspace ? 5 : 4} className="h-28 text-center text-sm text-muted-foreground">
                  No emails yet. Send one from a lead page, or a test from a template.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {rows.length === 200 && <p className="text-xs text-muted-foreground">Showing the 200 most recent.</p>}

      <Sheet open={open !== null} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">{open && <EmailDetail row={open} tz={tz} onChanged={() => router.refresh()} />}</SheetContent>
      </Sheet>
    </div>
  );
}

function EmailDetail({ row, tz, onChanged }: { row: EmailLogRow; tz: string; onChanged: () => void }) {
  const [pending, start] = useTransition();
  const ws = row.workspace?.slug;

  const sendNow = () =>
    ws &&
    start(async () => {
      const res = await sendQueuedEmail(ws, row.id);
      if (!res.ok) toast.error(res.error);
      else if (res.data.status === "SENT") toast.success("Sent");
      else if (res.data.status === "FAILED") toast.error(res.data.error);
      else toast.info(res.data.reason);
      onChanged();
    });
  const cancel = () =>
    ws &&
    start(async () => {
      const res = await cancelQueuedEmail(ws, row.id);
      if (!res.ok) toast.error(res.error);
      else toast.success("Cancelled — nothing was sent.");
      onChanged();
    });

  return (
    <>
      <SheetHeader className="px-0">
        <SheetTitle className="pr-6 leading-snug">{row.subject}</SheetTitle>
        <SheetDescription asChild>
          <dl className="grid grid-cols-[5.5rem_1fr] gap-x-2 gap-y-1 text-xs">
            <dt>Status</dt>
            <dd>
              <span className={cn("rounded-full px-2 py-0.5 font-medium", STATUS_CLASS[row.status])}>{label(row.status)}</span>
              {row.isTest && " · test"}
            </dd>
            <dt>From</dt>
            <dd>
              {row.fromName} &lt;{row.fromEmail}&gt;
            </dd>
            <dt>To</dt>
            <dd>
              {row.toEmail}
              {row.lead && row.workspace && (
                <>
                  {" · "}
                  <Link href={`/${row.workspace.slug}/leads/${row.lead.id}`} className="text-gold hover:underline">
                    {row.lead.businessName}
                  </Link>
                </>
              )}
            </dd>
            {row.template && (
              <>
                <dt>Template</dt>
                <dd>{row.template.name}</dd>
              </>
            )}
            <dt>Created</dt>
            <dd>{formatDateTime(row.createdAt, tz)}</dd>
            {row.sentAt && (
              <>
                <dt>Sent</dt>
                <dd>{formatDateTime(row.sentAt, tz)}</dd>
              </>
            )}
            {row.messageId && (
              <>
                <dt>Message-ID</dt>
                <dd className="break-all font-mono">{row.messageId}</dd>
              </>
            )}
          </dl>
        </SheetDescription>
      </SheetHeader>

      <div className="flex flex-col gap-4 pb-6">
        {row.error && (
          <div role="alert" className="flex gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>{row.error}</span>
          </div>
        )}
        {row.status === "QUEUED" && ws && (
          <div className="flex gap-2">
            <Button size="sm" onClick={sendNow} disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Send now
            </Button>
            <Button size="sm" variant="outline" onClick={cancel} disabled={pending}>
              <X className="size-4" /> Cancel
            </Button>
          </div>
        )}
        <Tabs defaultValue="html">
          <TabsList>
            <TabsTrigger value="html">As sent</TabsTrigger>
            <TabsTrigger value="text">Plain text</TabsTrigger>
          </TabsList>
          <TabsContent value="html">
            {/* sandbox="" : no scripts, no forms, no navigation — just the exact HTML we sent. */}
            <iframe
              title="Email HTML"
              sandbox=""
              srcDoc={row.bodyHtml ?? `<pre>${row.bodyText.replace(/</g, "&lt;")}</pre>`}
              className="h-[55vh] w-full rounded-md border bg-white"
            />
          </TabsContent>
          <TabsContent value="text">
            <pre className="max-h-[55vh] overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs whitespace-pre-wrap">{row.bodyText}</pre>
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
