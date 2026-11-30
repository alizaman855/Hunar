import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Mail, MessageCircle, Users } from "lucide-react";
import type { EnrollmentStatus } from "@prisma/client";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatDateTime } from "@/lib/format";
import { recipientTimezone } from "@/lib/timezones";
import { requireWorkspace } from "@/server/auth/guards";
import { getSettings } from "@/server/settings";
import { effectiveDailyLimit } from "@/lib/warmup";
import { getSequenceDetail, type EnrollmentRow } from "@/features/sequences/queries";
import { ENROLLMENT_STATUS_DOT, ENROLLMENT_STATUS_LABEL, stepDays } from "@/features/sequences/constants";
import { EnrollmentControls } from "@/features/sequences/components/enrollment-controls";
import { StatusDot } from "@/components/ui/status-dot";
import { EmptyState } from "@/features/email/components/empty-state";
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
        <ArrowLeft className="size-4" aria-hidden /> Sequences
      </Link>
      <PageHeader title={sequence.name} description={sequence.description ?? undefined} />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Steps</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {sequence.steps.map((s, i) => (
              <li key={s.id} className="rounded-md border border-border bg-background p-3 text-sm">
                <div className="flex items-center gap-2 font-medium">
                  {s.channel === "EMAIL" ? (
                    <Mail className="size-4 text-muted-foreground" aria-hidden />
                  ) : (
                    <MessageCircle className="size-4 text-muted-foreground" aria-hidden />
                  )}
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

      <div role="tablist" className="mb-3 inline-flex max-w-full flex-wrap rounded-md border border-border bg-muted p-0.5">
        {FILTERS.map((f) => {
          const n = f.statuses ? enrollments.filter((e) => f.statuses!.includes(e.status)).length : enrollments.length;
          return (
            <Link
              key={f.key}
              role="tab"
              aria-selected={f.key === filter.key}
              href={`/${ws}/outreach/sequences/${sequenceId}?status=${f.key}`}
              className={cn(
                "inline-flex h-10 items-center gap-1.5 rounded-sm border px-3 text-[13px] transition-colors md:h-8 md:px-2.5",
                f.key === filter.key
                  ? "border-border bg-surface font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label} <span className="text-xs text-muted-foreground tabular-nums">{n}</span>
            </Link>
          );
        })}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No leads here"
          description="Enroll from a lead page, or select leads in the leads table and choose Enroll."
          action={
            <Button asChild size="sm" variant="outline">
              <Link href={`/${ws}/leads`}>Go to leads</Link>
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Lead</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Step</TableHead>
                <TableHead>Next send</TableHead>
                <TableHead>Last sent</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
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
                    <StatusDot dotClassName={ENROLLMENT_STATUS_DOT[e.status]}>{ENROLLMENT_STATUS_LABEL[e.status]}</StatusDot>
                    {e.stopReason && <div className="mt-1 max-w-56 text-xs whitespace-normal text-muted-foreground">{e.stopReason}</div>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {e.status === "COMPLETED" ? `${sequence.steps.length} of ${sequence.steps.length}` : `${Math.min(e.currentStep + 1, sequence.steps.length)} of ${sequence.steps.length}`}
                    <div className="text-xs text-muted-foreground">{e.sentCount} sent</div>
                  </TableCell>
                  <TableCell className="tabular-nums">{nextLabel(e, tz)}</TableCell>
                  <TableCell className="text-muted-foreground tabular-nums">{e.lastStepAt ? formatDate(e.lastStepAt, tz) : "—"}</TableCell>
                  <TableCell>
                    <EnrollmentControls ws={ws} id={e.id} status={e.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
