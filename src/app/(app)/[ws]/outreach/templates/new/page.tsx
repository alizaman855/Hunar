import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { requireWorkspace } from "@/server/auth/guards";
import { templateEditorContext } from "@/features/templates/editor-props";
import { TemplateEditor } from "@/features/templates/components/template-editor";

export const metadata: Metadata = { title: "New template" };

type Props = { params: Promise<{ ws: string }> };

export default async function NewTemplatePage({ params }: Props) {
  const { ws } = await params;
  const { workspace } = await requireWorkspace(ws);
  const ctx = await templateEditorContext(workspace);

  return (
    <>
      <Link href={`/${ws}/outreach/templates`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Templates
      </Link>
      <PageHeader title="New template" description={`@${workspace.handle} · sent as “${workspace.fromName}”`} />
      <TemplateEditor ws={ws} template={null} {...ctx} />
    </>
  );
}
