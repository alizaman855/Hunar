import type { Metadata } from "next";
import Link from "next/link";
import { Package } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { StatusDot } from "@/components/ui/status-dot";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import { toDateInputValue } from "@/lib/dates";
import { requireWorkspace } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { formatPkr } from "@/features/sales/money";
import { countSamplesInTransit, listSamples } from "@/features/samples/queries";
import { SampleDeliveryDialog } from "@/features/samples/components/sample-dialogs";
import { EmptyState } from "@/components/ui/empty-state";
import { segmentItem, segmentRail } from "@/features/sales/components/ledger";

export const metadata: Metadata = { title: "Samples" };

type Props = { params: Promise<{ ws: string }>; searchParams: Promise<{ filter?: string }> };

export default async function SamplesPage({ params, searchParams }: Props) {
  const { ws } = await params;
  const inTransit = (await searchParams).filter === "in-transit";
  const { workspace } = await requireWorkspace(ws);
  const [samples, transitCount, tz] = await Promise.all([listSamples(workspace.id, inTransit), countSamplesInTransit(workspace.id), getBusinessTimezone()]);
  const today = toDateInputValue(new Date(), tz);

  return (
    <>
      <PageHeader title="Samples" description={`@${workspace.handle} · record a sample with “Mark sample sent” on a lead page`} />
      <div role="tablist" aria-label="Filter samples" className={`mb-3 ${segmentRail}`}>
        <Link role="tab" aria-selected={!inTransit} href={`/${ws}/samples`} className={segmentItem(!inTransit)}>
          All
        </Link>
        <Link role="tab" aria-selected={inTransit} href={`/${ws}/samples?filter=in-transit`} className={segmentItem(inTransit)}>
          In transit <span className="tabular-nums text-muted-foreground">{transitCount}</span>
        </Link>
      </div>
      {samples.length === 0 ? (
        <EmptyState
          icon={Package}
          title={inTransit ? "Nothing in transit" : "No samples out"}
          description={inTransit ? "Every sample has been delivered. Delivered samples are under All." : "Use “Mark sample sent” on a lead page. It shows here with its tracking number."}
          action={
            <Button asChild variant="outline" size="sm">
              {inTransit ? <Link href={`/${ws}/samples`}>Show all samples</Link> : <Link href={`/${ws}/leads`}>Go to leads</Link>}
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>Lead</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead className="text-right">Cost</TableHead>
                <TableHead>Courier / tracking</TableHead>
                <TableHead>Sent</TableHead>
                <TableHead>Delivered</TableHead>
                <TableHead>Feedback</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {samples.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.product}</TableCell>
                  <TableCell>
                    <Link href={`/${ws}/leads/${s.lead.id}`} className="hover:underline">
                      {s.lead.businessName}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{s.supplier?.name ?? "—"}</TableCell>
                  <TableCell className="text-right">{formatPkr(s.cost)}</TableCell>
                  <TableCell className="text-muted-foreground">{[s.courier, s.trackingNumber].filter(Boolean).join(" · ") || "—"}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(s.sentAt, tz)}</TableCell>
                  <TableCell>
                    {s.deliveredAt ? (
                      <span className="text-muted-foreground">{formatDate(s.deliveredAt, tz)}</span>
                    ) : (
                      <StatusDot dotClassName="bg-status-sample-sent">In transit</StatusDot>
                    )}
                  </TableCell>
                  <TableCell className="max-w-xs truncate text-muted-foreground" title={s.feedback ?? undefined}>
                    {s.feedback ?? "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <SampleDeliveryDialog ws={ws} today={today} sample={{ id: s.id, product: s.product, deliveredAt: toDateInputValue(s.deliveredAt, tz), feedback: s.feedback }} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
