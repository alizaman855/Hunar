import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/server/db";
import { getWorkspaceContext } from "@/server/auth/guards";

export const metadata: Metadata = { title: "Dashboard" };

type Props = { params: Promise<{ ws: string }> };

/** Phase 1 placeholder: proves workspace scoping end to end. Full KPIs land in phase 8. */
export default async function DashboardPage({ params }: Props) {
  const { ws } = await params;
  const { workspace, workspaces } = await getWorkspaceContext(ws);
  const scope = workspace ? [workspace] : workspaces;
  const ids = scope.map((w) => w.id);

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
