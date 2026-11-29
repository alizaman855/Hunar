import type { Metadata } from "next";
import { Suspense } from "react";
import { endOfTodayIn } from "@/lib/dates";
import { requireWorkspace } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { listLeads } from "@/features/leads/queries";
import { KanbanBoard } from "@/features/leads/components/kanban-board";
import { LeadsPageHeader } from "@/features/leads/components/leads-page-header";

export const metadata: Metadata = { title: "Pipeline" };

type Props = { params: Promise<{ ws: string }> };

export default async function LeadsBoardPage({ params }: Props) {
  const { ws } = await params;
  const { workspace } = await requireWorkspace(ws);
  const [leads, tz] = await Promise.all([listLeads(workspace.id), getBusinessTimezone()]);

  return (
    <>
      <LeadsPageHeader ws={ws} handle={workspace.handle} view="board" />
      <Suspense>
        <KanbanBoard ws={ws} leads={leads} tz={tz} dueBefore={endOfTodayIn(tz).toISOString()} />
      </Suspense>
    </>
  );
}
