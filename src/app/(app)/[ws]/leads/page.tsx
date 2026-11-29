import type { Metadata } from "next";
import { Suspense } from "react";
import { endOfTodayIn } from "@/lib/dates";
import { isAiConfigured } from "@/server/ai";
import { requireWorkspace } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { listActiveSequences, listLeads } from "@/features/leads/queries";
import { LeadsPageHeader } from "@/features/leads/components/leads-page-header";
import { LeadsTable } from "@/features/leads/components/leads-table";

export const metadata: Metadata = { title: "Leads" };

type Props = { params: Promise<{ ws: string }> };

export default async function LeadsPage({ params }: Props) {
  const { ws } = await params;
  const { workspace } = await requireWorkspace(ws);
  const [leads, sequences, tz] = await Promise.all([
    listLeads(workspace.id),
    listActiveSequences(workspace.id),
    getBusinessTimezone(),
  ]);

  return (
    <>
      <LeadsPageHeader ws={ws} handle={workspace.handle} view="table" />
      {/* useSearchParams (filters) needs a Suspense boundary. */}
      <Suspense>
        <LeadsTable ws={ws} leads={leads} sequences={sequences} aiEnabled={isAiConfigured()} tz={tz} dueBefore={endOfTodayIn(tz).toISOString()} />
      </Suspense>
    </>
  );
}
