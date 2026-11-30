"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { FileText, MessageSquare, NotebookPen, PackagePlus, Phone, Send } from "lucide-react";
import { toast } from "sonner";
import type { LeadStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { changeLeadStatus } from "@/features/leads/actions";
import { LEAD_STATUS_LABEL, LEAD_STATUSES, LEAD_TYPE_LABEL, type LoggableActivity } from "@/features/leads/constants";
import type { LeadDetail, SequenceOption } from "@/features/leads/queries";
import { EnrollDialog } from "@/features/sequences/components/enroll-dialog";
import type { SendContext } from "@/features/email/send";
import { ComposeEmailDialog } from "@/features/email/components/compose-email-dialog";
import { formatDate, formatUsd, relativeDue } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EditableField } from "@/features/leads/components/detail/editable-field";
import { LogActivityDialog } from "@/features/leads/components/detail/log-activity-dialog";
import { useSaveField } from "@/features/leads/components/detail/use-save-field";
import { WhatsAppButton } from "@/features/leads/components/detail/whatsapp-button";
import { LostReasonDialog } from "@/features/leads/components/lost-reason-dialog";
import { FlagBadges, StatusBadge } from "@/features/leads/components/status-badge";
import { AddDmTaskDialog } from "@/features/dm-tasks/components/add-dm-task-dialog";
import { MarkSampleSentDialog } from "@/features/samples/components/sample-dialogs";

type Props = {
  ws: string;
  lead: LeadDetail;
  emailCtx: SendContext;
  sequences: SequenceOption[];
  activeSequenceName: string | null;
  dmTemplates: { id: string; name: string; body: string }[];
  suppliers: { id: string; name: string }[];
  today: string;
  /** Business timezone for the summary dates. */
  tz: string;
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")).toUpperCase() || "?";
}

export function LeadHeader({ ws, lead, emailCtx, sequences, activeSequenceName, dmTemplates, suppliers, today, tz }: Props) {
  const saveField = useSaveField(ws, lead.id);
  const [status, setOptimisticStatus] = useOptimistic(lead.status);
  const [, startTransition] = useTransition();
  const [lostOpen, setLostOpen] = useState(false);
  const [logType, setLogType] = useState<LoggableActivity | null>(null);

  const commitStatus = (to: LeadStatus, lostReason?: string) =>
    startTransition(async () => {
      setOptimisticStatus(to);
      const res = await changeLeadStatus(ws, lead.id, to, lostReason);
      if (!res.ok) toast.error(res.error);
    });

  const subtitle = [LEAD_TYPE_LABEL[lead.type], lead.country].filter(Boolean).join(" · ");
  const due = relativeDue(lead.nextFollowUpAt, tz);
  const summary: [string, React.ReactNode][] = [
    ["Product", lead.productInterest ?? <span className="text-muted-foreground">—</span>],
    ["Quoted", lead.quotedPriceUsd !== null ? `${formatUsd(lead.quotedPriceUsd)} / pc` : <span className="text-muted-foreground">—</span>],
    [
      "Next follow-up",
      due ? (
        <span className={cn(due.overdue && "font-medium text-destructive", due.today && "font-medium text-gold")}>
          {formatDate(lead.nextFollowUpAt, tz)} · {due.label}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
    ],
    ["Last contact", formatDate(lead.lastContactAt, tz)],
  ];

  return (
    <div className="mb-6 flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
      <nav aria-label="Breadcrumb" className="type-label min-w-0 truncate">
        <Link href={`/${ws}/leads`} className="rounded-sm hover:text-foreground">
          Leads
        </Link>{" "}
        / {lead.businessName}
      </nav>

      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden
            className="mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-leather font-display text-base text-on-leather"
          >
            {initials(lead.contactPerson || lead.businessName)}
          </span>
          <div className="min-w-0">
            <dl className="-ml-1 [&_dd]:type-page-title">
              <EditableField
                label="Business name"
                kind="text"
                value={lead.businessName}
                onSave={(v) => (v ? saveField({ businessName: String(v) }) : Promise.resolve(false))}
                className="grid-cols-1 py-0 sm:grid-cols-1 [&>dt]:sr-only [&_button]:type-page-title"
              />
            </dl>
            {/* Status shows (and changes) in the select on the right, so the meta line skips the badge. */}
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
              {lead.contactPerson && <span className="text-foreground">{lead.contactPerson}</span>}
              {subtitle && <span>{subtitle}</span>}
              {lead.instagram && <span>@{lead.instagram}</span>}
              <FlagBadges doNotContact={lead.doNotContact} emailBounced={lead.emailBounced} />
            </div>
          </div>
        </div>

        <Select
          value={status}
          onValueChange={(v) => {
            const to = v as LeadStatus;
            if (to === "LOST") setLostOpen(true);
            else commitStatus(to);
          }}
        >
          <SelectTrigger className="w-full shrink-0 sm:w-44" aria-label="Status">
            <StatusBadge status={status} />
          </SelectTrigger>
          <SelectContent>
            {LEAD_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                <StatusBadge status={s} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap gap-2">
        <ComposeEmailDialog ws={ws} leadId={lead.id} businessName={lead.businessName} ctx={emailCtx} />
        <EnrollDialog ws={ws} leadId={lead.id} sequences={sequences} activeSequenceName={activeSequenceName} />
        <AddDmTaskDialog ws={ws} leadId={lead.id} instagram={lead.instagram} templates={dmTemplates} vars={emailCtx.vars} today={today} />
        <Button size="sm" variant="outline" onClick={() => setLogType("DM_SENT")}>
          <Send className="size-4" /> Log DM
        </Button>
        <Button size="sm" variant="outline" onClick={() => setLogType("WHATSAPP")}>
          <MessageSquare className="size-4" /> Log WhatsApp
        </Button>
        <Button size="sm" variant="outline" onClick={() => setLogType("CALL")}>
          <Phone className="size-4" /> Log call
        </Button>
        <Button size="sm" variant="outline" onClick={() => setLogType("NOTE")}>
          <NotebookPen className="size-4" /> Add note
        </Button>
        <WhatsAppButton
          ws={ws}
          leadId={lead.id}
          phone={lead.phone}
          contactPerson={lead.contactPerson}
          businessName={lead.businessName}
          productInterest={lead.productInterest}
        />
        <Button asChild size="sm" variant="outline">
          <Link href={`/${ws}/quotes/new?leadId=${lead.id}`}>
            <FileText className="size-4" /> Create quote
          </Link>
        </Button>
        <MarkSampleSentDialog ws={ws} leadId={lead.id} productInterest={lead.productInterest} suppliers={suppliers} today={today} />
        <Button asChild size="sm" variant="outline">
          <Link href={`/${ws}/orders/new?leadId=${lead.id}`}>
            <PackagePlus className="size-4" /> Create order
          </Link>
        </Button>
      </div>

      <dl className="grid grid-cols-2 gap-4 border-t border-border pt-4 sm:grid-cols-4">
        {summary.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="type-label">{k}</dt>
            <dd className="mt-1 truncate text-sm tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      <LogActivityDialog ws={ws} leadId={lead.id} type={logType} onClose={() => setLogType(null)} />
      <LostReasonDialog
        open={lostOpen}
        businessName={lead.businessName}
        onCancel={() => setLostOpen(false)}
        onConfirm={(reason) => {
          setLostOpen(false);
          commitStatus("LOST", reason);
        }}
      />
      <span className="sr-only" aria-live="polite">
        Status: {LEAD_STATUS_LABEL[status]}
      </span>
    </div>
  );
}
