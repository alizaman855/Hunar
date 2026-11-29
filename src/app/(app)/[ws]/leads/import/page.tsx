import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { requireWorkspace } from "@/server/auth/guards";
import { ImportWizard } from "@/features/leads/import/components/import-wizard";

export const metadata: Metadata = { title: "Import leads" };
// Large imports run in one server action; give them time.
export const maxDuration = 60;

type Props = { params: Promise<{ ws: string }> };

export default async function ImportPage({ params }: Props) {
  const { ws } = await params;
  const { workspace, workspaces } = await requireWorkspace(ws);

  return (
    <>
      <Link href={`/${ws}/leads`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Leads
      </Link>
      <PageHeader
        title="Import leads"
        description="Upload → map tabs & columns → review duplicates → import. Duplicates are checked across all workspaces."
      />
      <ImportWizard
        ws={ws}
        currentWorkspaceId={workspace.id}
        workspaces={workspaces.map(({ id, handle, name }) => ({ id, handle, name }))}
      />
    </>
  );
}
