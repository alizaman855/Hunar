import type { Metadata } from "next";
import Link from "next/link";
import { FileText } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatUsd } from "@/lib/format";
import { requireWorkspace } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { listQuotes } from "@/features/quotes/server";
import { QuoteStatusPill } from "@/features/sales/components/status-pills";
import { EmptyState } from "@/features/sales/components/ledger";

export const metadata: Metadata = { title: "Quotes" };

type Props = { params: Promise<{ ws: string }> };

export default async function QuotesPage({ params }: Props) {
  const { ws } = await params;
  const { workspace } = await requireWorkspace(ws);
  const [quotes, tz] = await Promise.all([listQuotes(workspace.id), getBusinessTimezone()]);

  return (
    <>
      <PageHeader title="Quotes" description={`@${workspace.handle} · create a quote from a lead page`} />
      {quotes.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No quotes yet"
          description="Open a lead and use “Create quote”. Each quote is numbered when created."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href={`/${ws}/leads`}>Go to leads</Link>
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Number</TableHead>
                <TableHead>Lead</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Valid until</TableHead>
                <TableHead>Created</TableHead>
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
                  <TableCell className="text-right">{formatUsd(q.totalUsd)}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(q.validUntil, tz)}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(q.createdAt, tz)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
