import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/server/db";
import { getWorkspaceContext } from "@/server/auth/guards";
import Link from "next/link";
import { MailOpen } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { getBusinessTimezone } from "@/server/settings";
import { unreadReplies } from "@/features/inbox/queries";

export const metadata: Metadata = { title: "Dashboard" };

type Props = { params: Promise<{ ws: string }> };

/** Phase 1 placeholder: proves workspace scoping end to end. Full KPIs land in phase 8. */
export default async function DashboardPage({ params }: Props) {
  const { ws } = await params;
  const { workspace, workspaces } = await getWorkspaceContext(ws);
  const scope = workspace ? [workspace] : workspaces;
  const ids = scope.map((w) => w.id);

  const [replies, tz] = await Promise.all([unreadReplies(ids, 10), getBusinessTimezone()]);
  const [leads, templates, sequences] = await Promise.all([
    db.lead.groupBy({ by: ["workspaceId"], where: { workspaceId: { in: ids } }, _count: { _all: true } }),
    db.emailTemplate.groupBy({
      by: ["workspaceId"],
      where: { workspaceId: { in: ids }, archived: false },
      _count: { _all: true },
    }),
    db.sequence.groupBy({ by: ["workspaceId"], where: { workspaceId: { in: ids } }, _count: { _all: true } }),
  ]);

  const count = (rows: { workspaceId: string; _count: { _all: number } }[], id: string) =>
    rows.find((r) => r.workspaceId === id)?._count._all ?? 0;

  return (
    <>
      <PageHeader
        title={workspace ? workspace.name : "All workspaces"}
        description={workspace ? `@${workspace.handle} · ${workspace.description ?? ""}` : "Totals across every page."}
      />
      <Card className="mb-4">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MailOpen className="size-4 text-gold" /> Replies waiting for you
            {replies.total > 0 && <span className="text-sm font-normal text-muted-foreground">{replies.total}</span>}
          </CardTitle>
          <CardDescription>Replies detected in the inbox. Their sequences have already stopped.</CardDescription>
        </CardHeader>
        <CardContent>
          {replies.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No new replies.</p>
          ) : (
            <ul className="flex flex-col divide-y">
              {replies.items.map((r) => (
                <li key={r.id} className="py-2">
                  <Link href={`/${r.wsSlug}/leads/${r.leadId}`} className="group flex flex-col gap-0.5">
                    <span className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium group-hover:text-gold group-hover:underline">{r.businessName}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {!workspace && `@${r.wsHandle} · `}
                        {formatDateTime(r.receivedAt, tz)}
                      </span>
                    </span>
                    <span className="truncate text-xs text-muted-foreground">{r.snippet || r.subject}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {scope.map((w) => (
          <Card key={w.id}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: w.color }} />@{w.handle}
              </CardTitle>
              <CardDescription>{w.name}</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-3 gap-2 text-center">
                <Stat label="Leads" value={count(leads, w.id)} />
                <Stat label="Templates" value={count(templates, w.id)} />
                <Stat label="Sequences" value={count(sequences, w.id)} />
              </dl>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-muted/60 px-2 py-3">
      <dd className="text-xl font-semibold tabular-nums">{value}</dd>
      <dt className="text-xs text-muted-foreground">{label}</dt>
    </div>
  );
}
