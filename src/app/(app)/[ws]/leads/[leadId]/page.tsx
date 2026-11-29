import type { Metadata } from "next";
import { requireWorkspace } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { getLeadDetail } from "@/features/leads/queries";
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
  const emailCtx = await getSendContext(workspace, lead);

  return (
    <>
      <LeadHeader ws={ws} lead={lead} emailCtx={emailCtx} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <LeadFields ws={ws} lead={lead} tz={tz} />
        <LeadRelated lead={lead} tz={tz} />
      </div>
    </>
  );
}
