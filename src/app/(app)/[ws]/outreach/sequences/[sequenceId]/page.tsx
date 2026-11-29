import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Mail, MessageCircle } from "lucide-react";
import type { EnrollmentStatus } from "@prisma/client";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatDateTime } from "@/lib/format";
import { recipientTimezone } from "@/lib/timezones";
import { requireWorkspace } from "@/server/auth/guards";
import { getSettings } from "@/server/settings";
import { effectiveDailyLimit } from "@/lib/warmup";
import { getSequenceDetail, type EnrollmentRow } from "@/features/sequences/queries";
import { ENROLLMENT_STATUS_CLASS, ENROLLMENT_STATUS_LABEL, stepDays } from "@/features/sequences/constants";
import { EnrollmentControls } from "@/features/sequences/components/enrollment-controls";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Sequence" };

type Props = { params: Promise<{ ws: string; sequenceId: string }>; searchParams: Promise<{ status?: string }> };

const FILTERS: { key: string; label: string; statuses: EnrollmentStatus[] | null }[] = [
  { key: "running", label: "Running", statuses: ["ACTIVE", "PAUSED"] },
  { key: "ended", label: "Ended", statuses: ["COMPLETED", "STOPPED_REPLIED", "STOPPED_MANUAL"] },
  { key: "all", label: "All", statuses: null },
];

function nextLabel(e: EnrollmentRow, tz: string): string {
  if (e.status === "PAUSED") return "Paused";
  if (e.status !== "ACTIVE") return "—";
  if (e.queuedFor) return `Sending ${formatDateTime(e.queuedFor, tz)}`;
  if (e.waitingOnDm) return "Waiting for DM task";
  if (e.nextRunAt) return e.nextRunAt <= new Date() ? "Due — next worker run" : formatDateTime(e.nextRunAt, tz);
  return "—";
}

export default async function SequenceDetailPage({ params, searchParams }: Props) {
  const { ws, sequenceId } = await params;
  const { status } = await searchParams;
  const filter = FILTERS.find((f) => f.key === status) ?? FILTERS[0]!;
  const { workspace } = await requireWorkspace(ws);
  const [{ sequence, enrollments }, settings] = await Promise.all([getSequenceDetail(workspace.id, sequenceId), getSettings()]);
  const tz = settings.businessTimezone;
  const days = stepDays(sequence.steps);
  const rows = filter.statuses ? enrollments.filter((e) => filter.statuses!.includes(e.status)) : enrollments;

  return (
    <>
      <Link href={`/${ws}/outreach/sequences`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Sequences
      </Link>
      <PageHeader title={sequence.name} description={sequence.description ?? undefined} />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-sm">Steps</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {sequence.steps.map((s, i) => (
              <li key={s.id} className="rounded-md border p-3 text-sm">
                <div className="flex items-center gap-1.5 font-medium">
                  {s.channel === "EMAIL" ? <Mail className="size-3.5 text-gold" /> : <MessageCircle className="size-3.5 text-gold" />}
                  Step {i + 1} · Day {days[i]}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {i === 0 ? "Right after enrolling" : `${s.delayDays} day${s.delayDays === 1 ? "" : "s"} after step ${i} is sent`}
                </div>
                <div className="mt-1 text-xs">
                  {s.template ? (
                    <Link href={`/${ws}/outreach/templates/${s.template.id}`} className="text-gold hover:underline">
                      {s.template.name}
                    </Link>
                  ) : (
                    (s.channel === "DM_TASK" ? "Instagram DM task" : "No template")
                  )}
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-muted-foreground">
            Emails go out {settings.sendWindowStartHour}:00–{settings.sendWindowEndHour}:00 in each lead&apos;s timezone, {settings.minGapMinutes}–
            {settings.maxGapMinutes} min apart, within the daily limit of {effectiveDailyLimit(settings)}. One step per lead per run; a late step
            never causes a burst. Follow-ups reply in the same Gmail thread.
          </p>
        </CardContent>
      </Card>

      <div role="tablist" className="mb-3 inline-flex rounded-md bg-muted p-0.5">
        {FILTERS.map((f) => {
          const n = f.statuses ? enrollments.filter((e) => f.statuses!.includes(e.status)).length : enrollments.length;
          return (
            <Link
              key={f.key}
              role="tab"
              aria-selected={f.key === filter.key}
              href={`/${ws}/outreach/sequences/${sequenceId}?status=${f.key}`}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-sm",
                f.key === filter.key ? "bg-background font-medium shadow-xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label} <span className="text-xs tabular-nums opacity-70">{n}</span>
            </Link>
          );
        })}
      </div>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs">Lead</TableHead>
              <TableHead className="text-xs">Status</TableHead>
              <TableHead className="text-xs">Step</TableHead>
              <TableHead className="text-xs">Next send</TableHead>
              <TableHead className="text-xs">Last sent</TableHead>
              <TableHead className="text-xs" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((e) => (
              <TableRow key={e.id}>
                <TableCell>
                  <Link href={`/${ws}/leads/${e.lead.id}`} className="font-medium hover:text-gold hover:underline">
                    {e.lead.businessName}
                  </Link>
                  <div className="text-xs text-muted-foreground">
                    {e.lead.email ?? "no email"} · {recipientTimezone(e.lead)}
                  </div>
                </TableCell>
                <TableCell>
                  <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", ENROLLMENT_STATUS_CLASS[e.status])}>
                    {ENROLLMENT_STATUS_LABEL[e.status]}
                  </span>
                  {e.stopReason && <div className="mt-1 max-w-56 text-xs text-muted-foreground">{e.stopReason}</div>}
                </TableCell>
                <TableCell className="text-sm whitespace-nowrap">
                  {e.status === "COMPLETED" ? `${sequence.steps.length} of ${sequence.steps.length}` : `${Math.min(e.currentStep + 1, sequence.steps.length)} of ${sequence.steps.length}`}
                  <div className="text-xs text-muted-foreground">{e.sentCount} sent</div>
                </TableCell>
                <TableCell className="text-sm whitespace-nowrap">{nextLabel(e, tz)}</TableCell>
                <TableCell className="text-sm whitespace-nowrap text-muted-foreground">{e.lastStepAt ? formatDate(e.lastStepAt, tz) : "—"}</TableCell>
                <TableCell>
                  <EnrollmentControls ws={ws} id={e.id} status={e.status} />
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                  No leads here. Enroll from a lead page or select leads in the table → Enroll.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
