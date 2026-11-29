import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import { toDateInputValue } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { requireWorkspace } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { formatPkr } from "@/features/sales/money";
import { countSamplesInTransit, listSamples } from "@/features/samples/queries";
import { SampleDeliveryDialog } from "@/features/samples/components/sample-dialogs";

export const metadata: Metadata = { title: "Samples" };

type Props = { params: Promise<{ ws: string }>; searchParams: Promise<{ filter?: string }> };

export default async function SamplesPage({ params, searchParams }: Props) {
  const { ws } = await params;
  const inTransit = (await searchParams).filter === "in-transit";
  const { workspace } = await requireWorkspace(ws);
  const [samples, transitCount, tz] = await Promise.all([listSamples(workspace.id, inTransit), countSamplesInTransit(workspace.id), getBusinessTimezone()]);
  const today = toDateInputValue(new Date(), tz);

  const tab = (active: boolean) =>
    cn("inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-sm", active ? "bg-background font-medium shadow-xs" : "text-muted-foreground hover:text-foreground");

  return (
    <>
      <PageHeader title="Samples" description={`@${workspace.handle} · record a sample with “Mark sample sent” on a lead page`} />
      <div role="tablist" className="mb-3 inline-flex rounded-md bg-muted p-0.5">
        <Link role="tab" aria-selected={!inTransit} href={`/${ws}/samples`} className={tab(!inTransit)}>
          All
        </Link>
        <Link role="tab" aria-selected={inTransit} href={`/${ws}/samples?filter=in-transit`} className={tab(inTransit)}>
          In transit <span className="text-xs tabular-nums opacity-70">{transitCount}</span>
        </Link>
      </div>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs">Product</TableHead>
              <TableHead className="text-xs">Lead</TableHead>
              <TableHead className="text-xs">Supplier</TableHead>
              <TableHead className="text-right text-xs">Cost</TableHead>
              <TableHead className="text-xs">Courier / tracking</TableHead>
              <TableHead className="text-xs">Sent</TableHead>
              <TableHead className="text-xs">Delivered</TableHead>
              <TableHead className="text-xs">Feedback</TableHead>
              <TableHead />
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
                <TableCell className="text-sm">{s.supplier?.name ?? "—"}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPkr(s.cost)}</TableCell>
                <TableCell className="text-sm">{[s.courier, s.trackingNumber].filter(Boolean).join(" · ") || "—"}</TableCell>
                <TableCell className="text-xs whitespace-nowrap text-muted-foreground">{formatDate(s.sentAt, tz)}</TableCell>
                <TableCell className="text-xs whitespace-nowrap">
                  {s.deliveredAt ? formatDate(s.deliveredAt, tz) : <span className="font-medium text-amber-700 dark:text-amber-300">In transit</span>}
                </TableCell>
                <TableCell className="max-w-xs truncate text-sm text-muted-foreground" title={s.feedback ?? undefined}>
                  {s.feedback ?? "—"}
                </TableCell>
                <TableCell className="text-right">
                  <SampleDeliveryDialog ws={ws} today={today} sample={{ id: s.id, product: s.product, deliveredAt: toDateInputValue(s.deliveredAt, tz), feedback: s.feedback }} />
                </TableCell>
              </TableRow>
            ))}
            {samples.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} className="h-24 text-center text-sm text-muted-foreground">
                  {inTransit ? "No samples in transit. Delivered samples are under All." : "No samples yet. Use “Mark sample sent” on a lead page."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
