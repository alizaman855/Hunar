import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { toDateInputValue, zonedMidnight, parseDateText } from "@/lib/dates";
import { getWorkspaceContext } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { isAiConfigured } from "@/server/ai";
import { addDaysIso, calendarDays, isIsoDate, type CalendarView } from "@/features/content/model";
import { listPosts, listUnscheduled } from "@/features/content/queries";
import { ContentPlanner } from "@/features/content/components/content-planner";

export const metadata: Metadata = { title: "Content" };

type Props = { params: Promise<{ ws: string }>; searchParams: Promise<{ view?: string; date?: string }> };

export default async function ContentPage({ params, searchParams }: Props) {
  const { ws } = await params;
  const sp = await searchParams;
  const { workspace, workspaces } = await getWorkspaceContext(ws);
  const scope = workspace ? [workspace] : workspaces;
  const tz = await getBusinessTimezone();
  const today = toDateInputValue(new Date(), tz);
  const view: CalendarView = sp.view === "week" || sp.view === "list" ? sp.view : "month";
  const anchor = isIsoDate(sp.date) ? sp.date : today;

  let posts;
  if (view === "list") {
    posts = await listPosts(scope, tz, {});
  } else {
    const days = calendarDays(view, anchor);
    const at = (iso: string) => zonedMidnight(parseDateText(iso)!, tz);
    posts = await listPosts(scope, tz, { from: at(days[0]!), to: at(addDaysIso(days.at(-1)!, 1)) });
  }
  const unscheduled = view === "list" ? [] : await listUnscheduled(scope, tz);

  return (
    <>
      <PageHeader title="Content" description={workspace ? `@${workspace.handle} · content planner` : "All pages · content planner"} />
      <ContentPlanner
        ws={ws}
        view={view}
        anchor={anchor}
        today={today}
        posts={posts}
        unscheduled={unscheduled}
        workspaces={scope.map((w) => ({ id: w.id, handle: w.handle }))}
        aiEnabled={isAiConfigured()}
      />
    </>
  );
}
