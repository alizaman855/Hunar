import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import { requireWorkspace } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { countTemplates, listTemplates } from "@/features/templates/queries";
import { TEMPLATE_CATEGORY_LABEL } from "@/features/templates/schemas";
import { EmptyState } from "@/features/email/components/empty-state";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Templates" };

type Props = { params: Promise<{ ws: string }>; searchParams: Promise<{ archived?: string }> };

export default async function TemplatesPage({ params, searchParams }: Props) {
  const { ws } = await params;
  const archived = (await searchParams).archived === "1";
  const { workspace } = await requireWorkspace(ws);
  const [templates, counts, tz] = await Promise.all([
    listTemplates(workspace.id, archived),
    countTemplates(workspace.id),
    getBusinessTimezone(),
  ]);

  const tab = (active: boolean) =>
    cn(
      "inline-flex h-10 items-center gap-1.5 rounded-sm border px-3 text-[13px] transition-colors md:h-8 md:px-2.5",
      active ? "border-border bg-surface font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
    );

  return (
    <>
      <PageHeader
        title="Templates"
        description={`@${workspace.handle} · variables: {{contactPerson}} {{businessName}} {{productInterest}} {{personalLine}} {{signature}}`}
        actions={
          <Button asChild size="sm">
            <Link href={`/${ws}/outreach/templates/new`}>
              <Plus className="size-4" /> New template
            </Link>
          </Button>
        }
      />

      <div role="tablist" className="mb-3 inline-flex rounded-md border border-border bg-card p-0.5">
        <Link role="tab" aria-selected={!archived} href={`/${ws}/outreach/templates`} className={tab(!archived)}>
          Active <span className="text-xs text-muted-foreground tabular-nums">{counts.active}</span>
        </Link>
        <Link role="tab" aria-selected={archived} href={`/${ws}/outreach/templates?archived=1`} className={tab(archived)}>
          Archived <span className="text-xs text-muted-foreground tabular-nums">{counts.archived}</span>
        </Link>
      </div>

      {templates.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={archived ? "No archived templates" : "No templates yet"}
          description={
            archived
              ? "Archive one from its editor to hide it from pickers."
              : "Write your first email template, or run npm run db:seed for the starter set."
          }
          action={
            archived ? undefined : (
              <Button asChild size="sm" variant="outline">
                <Link href={`/${ws}/outreach/templates/new`}>
                  <Plus className="size-4" /> New template
                </Link>
              </Button>
            )
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>Used</TableHead>
                <TableHead>Updated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {templates.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>
                    <Link href={`/${ws}/outreach/templates/${t.id}`} className="font-medium hover:text-gold hover:underline">
                      {t.name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{TEMPLATE_CATEGORY_LABEL[t.category]}</Badge>
                  </TableCell>
                  <TableCell className="max-w-md truncate text-muted-foreground">{t.subject}</TableCell>
                  <TableCell className="text-muted-foreground tabular-nums">
                    {t._count.emails} sent{t._count.steps ? ` · ${t._count.steps} step${t._count.steps === 1 ? "" : "s"}` : ""}
                  </TableCell>
                  <TableCell className="text-muted-foreground tabular-nums">{formatDate(t.updatedAt, tz)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
