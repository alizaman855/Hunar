import type { Metadata } from "next";
import { Suspense } from "react";
import type { EmailStatus } from "@prisma/client";
import { PageHeader } from "@/components/layout/page-header";
import { getWorkspaceContext } from "@/server/auth/guards";
import { isEmailConfigured, senderAddress } from "@/server/email";
import { getSettings } from "@/server/settings";
import { effectiveDailyLimit } from "@/lib/warmup";
import { countSentToday } from "@/features/email/send";
import { listEmailLog, LOG_STATUSES } from "@/features/email/queries";
import { EmailLog } from "@/features/email/components/email-log";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Email log" };

type Props = {
  params: Promise<{ ws: string }>;
  searchParams: Promise<{ status?: string; kind?: string; workspace?: string }>;
};

export default async function EmailLogPage({ params, searchParams }: Props) {
  const { ws } = await params;
  const sp = await searchParams;
  const { workspace, workspaces } = await getWorkspaceContext(ws);

  const scope = workspace ? [workspace] : sp.workspace ? workspaces.filter((w) => w.slug === sp.workspace) : workspaces;
  const status = (LOG_STATUSES as readonly string[]).includes(sp.status ?? "") ? (sp.status as EmailStatus) : undefined;
  const kind = sp.kind === "test" || sp.kind === "outreach" ? sp.kind : undefined;

  const settings = await getSettings();
  const [rows, sentToday] = await Promise.all([
    listEmailLog({ workspaceIds: scope.map((w) => w.id), status, kind }),
    countSentToday(settings.businessTimezone),
  ]);
  const limitReached = sentToday >= effectiveDailyLimit(settings);

  return (
    <>
      <PageHeader
        title="Email log"
        description={
          <>
            {workspace ? `@${workspace.handle}` : "All workspaces"} · sending from {senderAddress()} ·{" "}
            <span className={cn("tabular-nums", limitReached && "font-medium text-destructive")}>
              {sentToday} of {effectiveDailyLimit(settings)} sent today
            </span>
            {!isEmailConfigured() && <span className="text-destructive"> · SMTP_PASS not set, sending disabled</span>}
          </>
        }
      />
      <Suspense>
        <EmailLog
          rows={rows}
          tz={settings.businessTimezone}
          showWorkspace={!workspace}
          workspaces={workspaces.map(({ slug, handle }) => ({ slug, handle }))}
        />
      </Suspense>
    </>
  );
}
