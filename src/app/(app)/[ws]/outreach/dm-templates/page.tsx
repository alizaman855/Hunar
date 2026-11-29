import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { requireWorkspace } from "@/server/auth/guards";
import { getSettings } from "@/server/settings";
import { signatureFor, varsFor } from "@/features/email/send";
import { listDmTemplates } from "@/features/dm-tasks/queries";
import { DmTemplatesManager } from "@/features/dm-tasks/components/dm-templates-manager";

export const metadata: Metadata = { title: "DM templates" };

type Props = { params: Promise<{ ws: string }> };

export default async function DmTemplatesPage({ params }: Props) {
  const { ws } = await params;
  const { workspace } = await requireWorkspace(ws);
  const [templates, settings] = await Promise.all([listDmTemplates(workspace.id), getSettings()]);
  const sampleVars = varsFor(
    { contactPerson: "James", businessName: "Iron Fist Boxing", productInterest: "boxing gloves", personalLine: "Loved the new fight-night reel on your page." },
    signatureFor(workspace, settings.signature),
  );

  return (
    <>
      <PageHeader
        title="DM templates"
        description={`@${workspace.handle} · variables: {{contactPerson}} {{businessName}} {{productInterest}} {{personalLine}} {{signature}}`}
      />
      <DmTemplatesManager ws={ws} templates={templates} sampleVars={sampleVars} />
    </>
  );
}
