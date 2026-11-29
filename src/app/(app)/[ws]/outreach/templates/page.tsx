import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import { requireWorkspace } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { countTemplates, listTemplates } from "@/features/templates/queries";
import { TEMPLATE_CATEGORY_LABEL } from "@/features/templates/schemas";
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
      "inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-sm",
      active ? "bg-background font-medium shadow-xs" : "text-muted-foreground hover:text-foreground",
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

      <div role="tablist" className="mb-3 inline-flex rounded-md bg-muted p-0.5">
        <Link role="tab" aria-selected={!archived} href={`/${ws}/outreach/templates`} className={tab(!archived)}>
          Active <span className="text-xs tabular-nums opacity-70">{counts.active}</span>
        </Link>
        <Link role="tab" aria-selected={archived} href={`/${ws}/outreach/templates?archived=1`} className={tab(archived)}>
          Archived <span className="text-xs tabular-nums opacity-70">{counts.archived}</span>
        </Link>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs">Name</TableHead>
              <TableHead className="text-xs">Category</TableHead>
              <TableHead className="text-xs">Subject</TableHead>
              <TableHead className="text-xs">Used</TableHead>
              <TableHead className="text-xs">Updated</TableHead>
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
                  <Badge variant="secondary">{TEMPLATE_CATEGORY_LABEL[t.category]}</Badge>
                </TableCell>
                <TableCell className="max-w-md truncate font-mono text-xs text-muted-foreground">{t.subject}</TableCell>
                <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                  {t._count.emails} sent{t._count.steps ? ` · ${t._count.steps} step${t._count.steps === 1 ? "" : "s"}` : ""}
                </TableCell>
                <TableCell className="text-xs whitespace-nowrap text-muted-foreground">{formatDate(t.updatedAt, tz)}</TableCell>
              </TableRow>
            ))}
            {templates.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center text-sm text-muted-foreground">
                  {archived ? "No archived templates. Archive one from its editor to hide it from pickers." : "No templates yet. Click “New template”, or run npm run db:seed for the starter set."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
