"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, FileText, MessageSquare, NotebookPen, PackagePlus, Phone, Send } from "lucide-react";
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
import { countryFlag } from "@/lib/countries";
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
};

export function LeadHeader({ ws, lead, emailCtx, sequences, activeSequenceName, dmTemplates, suppliers, today }: Props) {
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

  const subtitle = [
    lead.country && `${countryFlag(lead.country)} ${lead.country}`,
    LEAD_TYPE_LABEL[lead.type],
    lead.contactPerson,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="mb-6 flex flex-col gap-4">
      <Link href={`/${ws}/leads`} className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Leads
      </Link>

      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <dl className="-ml-1 [&_dd]:text-xl [&_dd]:font-semibold md:[&_dd]:text-2xl">
            <EditableField
              label="Business name"
              kind="text"
              value={lead.businessName}
              onSave={(v) => (v ? saveField({ businessName: String(v) }) : Promise.resolve(false))}
              className="grid-cols-1 py-0 sm:grid-cols-1 [&>dt]:sr-only [&_button]:text-xl md:[&_button]:text-2xl"
            />
          </dl>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {subtitle && <span>{subtitle}</span>}
            <FlagBadges doNotContact={lead.doNotContact} emailBounced={lead.emailBounced} />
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
          <SelectTrigger className="w-44" aria-label="Status">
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
