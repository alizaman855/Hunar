import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatUsd } from "@/lib/format";
import { requireWorkspace } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { listQuotes } from "@/features/quotes/server";
import { QuoteStatusPill } from "@/features/sales/components/status-pills";

export const metadata: Metadata = { title: "Quotes" };

type Props = { params: Promise<{ ws: string }> };

export default async function QuotesPage({ params }: Props) {
  const { ws } = await params;
  const { workspace } = await requireWorkspace(ws);
  const [quotes, tz] = await Promise.all([listQuotes(workspace.id), getBusinessTimezone()]);

  return (
    <>
      <PageHeader title="Quotes" description={`@${workspace.handle} · create a quote from a lead page`} />
      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs">Number</TableHead>
              <TableHead className="text-xs">Lead</TableHead>
              <TableHead className="text-xs">Status</TableHead>
              <TableHead className="text-right text-xs">Total</TableHead>
              <TableHead className="text-xs">Valid until</TableHead>
              <TableHead className="text-xs">Created</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {quotes.map((q) => (
              <TableRow key={q.id}>
                <TableCell>
                  <Link href={`/${ws}/quotes/${q.id}`} className="font-medium tabular-nums hover:text-gold hover:underline">
                    {q.number}
                  </Link>
                </TableCell>
                <TableCell>
                  <Link href={`/${ws}/leads/${q.lead.id}`} className="hover:underline">
                    {q.lead.businessName}
                  </Link>
                </TableCell>
                <TableCell>
                  <QuoteStatusPill status={q.status} />
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatUsd(q.totalUsd)}</TableCell>
                <TableCell className="text-xs text-muted-foreground">{formatDate(q.validUntil, tz)}</TableCell>
                <TableCell className="text-xs text-muted-foreground">{formatDate(q.createdAt, tz)}</TableCell>
              </TableRow>
            ))}
            {quotes.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                  No quotes yet. Use “Create quote” on a lead page.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
