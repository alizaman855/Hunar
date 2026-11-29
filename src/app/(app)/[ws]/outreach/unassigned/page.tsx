import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { getWorkspaceContext } from "@/server/auth/guards";
import { db } from "@/server/db";
import { getSettings } from "@/server/settings";
import { formatDateTime } from "@/lib/format";
import { linkableLeads, listUnassigned } from "@/features/inbox/queries";
import { UnassignedInbox } from "@/features/inbox/components/unassigned-inbox";

export const metadata: Metadata = { title: "Unassigned inbox" };

type Props = { params: Promise<{ ws: string }>; searchParams: Promise<{ dismissed?: string }> };

export default async function UnassignedPage({ params, searchParams }: Props) {
  const { ws } = await params;
  const showDismissed = (await searchParams).dismissed === "1";
  const { workspace, workspaces } = await getWorkspaceContext(ws);
  const [rows, leads, settings, cursor] = await Promise.all([
    listUnassigned(showDismissed),
    linkableLeads(),
    getSettings(),
    db.inboxCursor.findFirst({ orderBy: { lastPolledAt: "desc" } }),
  ]);

  return (
    <>
      <PageHeader
        title="Unassigned inbox"
        description={
          <>
            Inbox emails that didn&apos;t match a lead. Newsletters and notifications are skipped; Gmail is read-only (nothing is marked read or
            moved).{" "}
            {cursor?.lastPolledAt ? `Last checked ${formatDateTime(cursor.lastPolledAt, settings.businessTimezone)}.` : "Not checked yet — start the worker."}
            {cursor?.lastError && <span className="text-destructive"> Last error: {cursor.lastError}</span>}
          </>
        }
        actions={
          <Link href={`/${ws}/outreach/unassigned${showDismissed ? "" : "?dismissed=1"}`} className="text-sm text-muted-foreground hover:text-foreground">
            {showDismissed ? "Hide dismissed" : "Show dismissed"}
          </Link>
        }
      />
      <UnassignedInbox
        rows={rows}
        leads={leads}
        workspaces={workspaces.map(({ id, handle }) => ({ id, handle }))}
        defaultWorkspaceId={workspace?.id ?? workspaces[0]?.id ?? ""}
        tz={settings.businessTimezone}
      />
    </>
  );
}
