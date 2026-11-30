import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { requireWorkspace } from "@/server/auth/guards";
import { templateEditorContext } from "@/features/templates/editor-props";
import { getTemplate } from "@/features/templates/queries";
import { TemplateEditor } from "@/features/templates/components/template-editor";

export const metadata: Metadata = { title: "Edit template" };

type Props = { params: Promise<{ ws: string; templateId: string }> };

export default async function EditTemplatePage({ params }: Props) {
  const { ws, templateId } = await params;
  const { workspace } = await requireWorkspace(ws);
  const [template, ctx] = await Promise.all([getTemplate(workspace.id, templateId), templateEditorContext(workspace)]);

  return (
    <>
      <Link href={`/${ws}/outreach/templates`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Templates
      </Link>
      <PageHeader title={template.name} description={`@${workspace.handle} · sent as “${workspace.fromName}”`} />
      <TemplateEditor
        key={template.updatedAt.toISOString()}
        ws={ws}
        template={{
          id: template.id,
          name: template.name,
          category: template.category,
          subject: template.subject,
          body: template.body,
          archived: template.archived,
          usedInSteps: template._count.steps,
        }}
        {...ctx}
      />
    </>
  );
}
