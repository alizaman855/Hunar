import type { Metadata } from "next";
import type { LeadStatus } from "@prisma/client";
import { PageHeader } from "@/components/layout/page-header";
import { formatUsd } from "@/lib/format";
import { getWorkspaceContext } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { LEAD_STATUS_DOT, LEAD_STATUS_LABEL } from "@/features/leads/constants";
import { getKpis, getSeries, getToday } from "@/features/dashboard/queries";
import { BarList, ColumnChart, StatGrid } from "@/features/dashboard/components/charts";
import { TodayPanel } from "@/features/dashboard/components/today-panel";

export const metadata: Metadata = { title: "Dashboard" };

type Props = { params: Promise<{ ws: string }> };

const FUNNEL: LeadStatus[] = ["NOT_CONTACTED", "MESSAGED", "REPLIED", "QUOTED", "SAMPLE_SENT", "ORDER", "LOST"];

export default async function DashboardPage({ params }: Props) {
  const { ws } = await params;
  const { workspace, workspaces } = await getWorkspaceContext(ws);
  const scope = workspace ? [workspace] : workspaces;
  const ids = scope.map((w) => w.id);
  const tz = await getBusinessTimezone();
  const [k, series, today] = await Promise.all([getKpis(ids), getSeries(ids, tz), getToday(scope, ws, tz)]);
  // Links into workspace-only pages only make sense inside one workspace.
  const link = (path: string) => (workspace ? `/${ws}${path}` : undefined);

  return (
    <>
      <PageHeader
        title={workspace ? workspace.name : "All workspaces"}
        description={workspace ? `@${workspace.handle}${workspace.description ? ` · ${workspace.description}` : ""}` : "Totals across every page."}
      />
      <div className="grid gap-6">
        <TodayPanel sections={today} />

        <StatGrid
          stats={[
            { label: "Total leads", value: String(k.total), href: link("/leads") },
            { label: "Messaged", value: String(k.messaged), sub: "first contact made" },
            { label: "Replied", value: String(k.replied) },
            { label: "Reply rate", value: k.replyRate === null ? "—" : `${k.replyRate}%`, sub: "replied ÷ messaged" },
            { label: "Quoted", value: String(k.quoted), sub: "leads with a quote", href: link("/quotes") },
            { label: "Samples", value: String(k.samples), href: link("/samples") },
            { label: "Orders", value: String(k.orders), sub: "excl. cancelled", href: link("/orders") },
            { label: "Order value", value: formatUsd(k.orderValue) },
            { label: "Profit", value: formatUsd(k.profit), sub: "at each order's rate", key: true },
            { label: "Outstanding", value: formatUsd(k.outstanding), sub: "payments due", href: link("/orders?status=open") },
          ]}
        />

        <div className="grid gap-6 lg:grid-cols-2">
          <BarList
            title="Pipeline by status"
            unit="leads"
            note="Where every lead is right now"
            data={FUNNEL.map((s) => ({ key: s, label: LEAD_STATUS_LABEL[s], value: k.status[s] ?? 0, dot: LEAD_STATUS_DOT[s] }))}
            hrefFor={(d) => link(`/leads?status=${d.key}`)}
          />
          <BarList title="Leads by country" unit="leads" note="Top 8, the rest in Other" data={series.leadsByCountry} />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <ColumnChart title="Emails sent per day · last 30 days" unit="emails" data={series.emailsPerDay} />
          <ColumnChart title="Replies per week · last 12 weeks" unit="replies" data={series.repliesPerWeek} />
          <ColumnChart title="DMs per day · last 30 days" unit="DMs" data={series.dmsPerDay} />
        </div>
      </div>
    </>
  );
}
