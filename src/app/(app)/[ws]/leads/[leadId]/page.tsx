import type { Metadata } from "next";
import { toDateInputValue } from "@/lib/dates";
import { isAiConfigured } from "@/server/ai";
import { requireWorkspace } from "@/server/auth/guards";
import { listDmTemplates } from "@/features/dm-tasks/queries";
import { listSupplierOptions } from "@/features/suppliers/queries";
import { getBusinessTimezone } from "@/server/settings";
import { getLeadDetail, listActiveSequences } from "@/features/leads/queries";
import { snippet } from "@/server/inbox/classify";
import { ReplyBanner } from "@/features/inbox/components/reply-banner";
import { getSendContext } from "@/features/email/send";
import { LeadFields } from "@/features/leads/components/detail/lead-fields";
import { LeadHeader } from "@/features/leads/components/detail/lead-header";
import { LeadRelated } from "@/features/leads/components/detail/lead-related";

type Props = { params: Promise<{ ws: string; leadId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { ws, leadId } = await params;
  const { workspace } = await requireWorkspace(ws);
  const lead = await getLeadDetail(workspace.id, leadId);
  return { title: lead.businessName };
}

export default async function LeadDetailPage({ params }: Props) {
  const { ws, leadId } = await params;
  const { workspace } = await requireWorkspace(ws);
  const [lead, tz] = await Promise.all([getLeadDetail(workspace.id, leadId), getBusinessTimezone()]);
  const [emailCtx, sequences, dmTemplates, suppliers] = await Promise.all([
    getSendContext(workspace, lead),
    listActiveSequences(workspace.id),
    listDmTemplates(workspace.id),
    listSupplierOptions(),
  ]);
  const aiEnabled = isAiConfigured();
  const unread = lead.emails.filter((e) => e.direction === "IN" && !e.readAt);
  const active = lead.enrollments.find((e) => e.status === "ACTIVE" || e.status === "PAUSED");

  return (
    <>
      <ReplyBanner ws={ws} leadId={lead.id} count={unread.length} latest={unread[0] ? snippet(unread[0].bodyText, 160) || unread[0].subject : ""} />
      <LeadHeader
        ws={ws}
        lead={lead}
        emailCtx={emailCtx}
        sequences={sequences}
        activeSequenceName={active?.sequence.name ?? null}
        dmTemplates={dmTemplates}
        suppliers={suppliers}
        today={toDateInputValue(new Date(), tz)}
        tz={tz}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <LeadFields ws={ws} lead={lead} tz={tz} aiEnabled={aiEnabled} />
        <LeadRelated ws={ws} lead={lead} tz={tz} emailCtx={emailCtx} aiEnabled={aiEnabled} />
      </div>
    </>
  );
}
