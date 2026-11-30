import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Mail, MessageCircle, Repeat } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireWorkspace } from "@/server/auth/guards";
import { listSequences } from "@/features/sequences/queries";
import { ENROLLMENT_STATUS_DOT, ENROLLMENT_STATUS_LABEL, stepDays } from "@/features/sequences/constants";
import { StatusDot } from "@/components/ui/status-dot";
import { EmptyState } from "@/features/email/components/empty-state";

export const metadata: Metadata = { title: "Sequences" };

type Props = { params: Promise<{ ws: string }> };

export default async function SequencesPage({ params }: Props) {
  const { ws } = await params;
  const { workspace } = await requireWorkspace(ws);
  const sequences = await listSequences(workspace.id);

  return (
    <>
      <PageHeader
        title="Sequences"
        description={`@${workspace.handle} · enroll leads from a lead page or in bulk from the leads table`}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {sequences.map((s) => {
          const days = stepDays(s.steps);
          return (
            <Card key={s.id}>
              <CardHeader>
                <CardTitle className="flex min-w-0 items-center justify-between gap-2">
                  <Link href={`/${ws}/outreach/sequences/${s.id}`} className="hover:text-gold hover:underline">
                    {s.name}
                  </Link>
                  {!s.active && (
                    <StatusDot dotClassName="bg-status-not-contacted" className="font-sans text-xs font-normal text-muted-foreground">
                      Off
                    </StatusDot>
                  )}
                </CardTitle>
                {s.description && <CardDescription>{s.description}</CardDescription>}
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <ol className="flex flex-wrap items-center gap-2 text-xs">
                  {s.steps.map((step, i) => (
                    <li key={step.id} className="flex items-center gap-2">
                      {i > 0 && <ArrowRight className="size-3.5 text-subtle" aria-hidden />}
                      <span className="inline-flex items-center gap-1.5 rounded-sm border border-border px-2 py-1 tabular-nums">
                        {step.channel === "EMAIL" ? (
                          <Mail className="size-3.5 text-muted-foreground" aria-hidden />
                        ) : (
                          <MessageCircle className="size-3.5 text-muted-foreground" aria-hidden />
                        )}
                        Day {days[i]}
                        <span className="text-muted-foreground">· {step.template?.name ?? (step.channel === "DM_TASK" ? "DM" : "no template")}</span>
                      </span>
                    </li>
                  ))}
                </ol>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {(Object.keys(ENROLLMENT_STATUS_LABEL) as (keyof typeof ENROLLMENT_STATUS_LABEL)[]).map((st) =>
                    s.counts[st] ? (
                      <StatusDot key={st} dotClassName={ENROLLMENT_STATUS_DOT[st]} className="text-xs">
                        {ENROLLMENT_STATUS_LABEL[st]} <span className="text-muted-foreground tabular-nums">{s.counts[st]}</span>
                      </StatusDot>
                    ) : null,
                  )}
                  {Object.keys(s.counts).length === 0 && <span className="text-xs text-muted-foreground">No leads enrolled yet</span>}
                </div>
              </CardContent>
            </Card>
          );
        })}
        {sequences.length === 0 && (
          <EmptyState
            icon={Repeat}
            title="No sequences yet"
            description={
              <>
                Run <code className="font-mono text-xs">npm run db:seed</code> to add the default 4-step sequence.
              </>
            }
            className="lg:col-span-2"
          />
        )}
      </div>
    </>
  );
}
