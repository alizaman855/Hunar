import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate } from "@/lib/format";
import { effectiveDailyLimit } from "@/lib/warmup";
import { getWorkspaceContext } from "@/server/auth/guards";
import { getSettings } from "@/server/settings";
import { BusinessForm, PasswordForm, SendingForm, WorkspaceForm } from "@/features/settings/components/settings-forms";

export const metadata: Metadata = { title: "Settings" };

type Props = { params: Promise<{ ws: string }> };

export default async function SettingsPage({ params }: Props) {
  const { ws } = await params;
  const { workspaces } = await getWorkspaceContext(ws);
  const s = await getSettings();

  return (
    <>
      <PageHeader title="Settings" description="Shared by every workspace, except the per-page section." />
      <div className="grid max-w-4xl gap-4">
        <SendingForm
          effectiveLimit={effectiveDailyLimit(s)}
          warmupSince={s.warmupStartedAt ? formatDate(s.warmupStartedAt, s.businessTimezone) : null}
          initial={{
            dailyEmailLimit: s.dailyEmailLimit,
            sendWindowStartHour: s.sendWindowStartHour,
            sendWindowEndHour: s.sendWindowEndHour,
            minGapMinutes: s.minGapMinutes,
            maxGapMinutes: s.maxGapMinutes,
            warmupMode: s.warmupMode,
            warmupStartVolume: s.warmupStartVolume,
            warmupWeeklyIncrement: s.warmupWeeklyIncrement,
            dryRun: s.dryRun,
          }}
        />
        <BusinessForm initial={{ usdToPkrRate: Number(s.usdToPkrRate), businessWhatsapp: s.businessWhatsapp ?? "", unsubscribeText: s.unsubscribeText }} />
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pages</CardTitle>
            <CardDescription>The From name and signature on each page&apos;s emails, and its daily Instagram DM limit.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {workspaces.map((w) => (
              <WorkspaceForm key={w.id} workspace={{ id: w.id, handle: w.handle, fromName: w.fromName, defaultSignature: w.defaultSignature ?? "", dmDailyLimit: w.dmDailyLimit }} />
            ))}
          </CardContent>
        </Card>
        <PasswordForm />
      </div>
    </>
  );
}
