import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { getWorkspaceContext } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { countDmsToday, listDmTemplatesFor, listDueDmTasks } from "@/features/dm-tasks/queries";
import { DmTaskList } from "@/features/dm-tasks/components/dm-task-list";

export const metadata: Metadata = { title: "DM tasks" };

type Props = { params: Promise<{ ws: string }> };

export default async function DmTasksPage({ params }: Props) {
  const { ws } = await params;
  const { workspace, workspaces } = await getWorkspaceContext(ws);
  const scope = workspace ? [workspace] : workspaces;
  const ids = scope.map((w) => w.id);
  const tz = await getBusinessTimezone();
  const [tasks, counts, templates] = await Promise.all([listDueDmTasks(scope, tz), countDmsToday(ids, tz), listDmTemplatesFor(ids)]);

  return (
    <>
      <PageHeader
        title="DM tasks"
        description={`${workspace ? `@${workspace.handle}` : "All workspaces"} · due today and overdue · you send each DM yourself on Instagram`}
        actions={
          workspace && (
            <Button asChild size="sm" variant="outline">
              <Link href={`/${ws}/outreach/dm-templates`}>DM templates</Link>
            </Button>
          )
        }
      />
      <DmTaskList
        ws={ws}
        tz={tz}
        tasks={tasks}
        templates={templates}
        counters={scope.map((w) => ({ id: w.id, handle: w.handle, sent: counts[w.id] ?? 0, limit: w.dmDailyLimit }))}
      />
    </>
  );
}
