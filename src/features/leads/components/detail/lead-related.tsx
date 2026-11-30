import Link from "next/link";
import { FileText, Mail, Package, Repeat, ShoppingBag, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { OrderStatusPill, QuoteStatusPill } from "@/features/sales/components/status-pills";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDate, formatDateTime, formatUsd } from "@/lib/format";
import type { LeadDetail } from "@/features/leads/queries";
import { ActivityTimeline } from "@/features/leads/components/detail/activity-timeline";
import { EnrollmentControls } from "@/features/sequences/components/enrollment-controls";
import { cn } from "@/lib/utils";
import type { SendContext } from "@/features/email/send";
import { AI_DISABLED_TEXT } from "@/features/ai/constants";
import { DraftReplyButton } from "@/features/ai/components/draft-reply-button";

const Empty = ({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: React.ReactNode }) => (
  <div className="flex flex-col items-center gap-3 py-8 text-center">
    <span className="inline-flex size-10 items-center justify-center rounded-full border border-border">
      <Icon className="size-[18px] text-muted-foreground" aria-hidden />
    </span>
    <div>
      <h3 className="type-section-title">{title}</h3>
      <p className="mt-1 max-w-[320px] text-sm text-muted-foreground">{children}</p>
    </div>
  </div>
);

const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");

type Props = { ws: string; lead: LeadDetail; tz: string; emailCtx: SendContext; aiEnabled: boolean };

export function LeadRelated({ ws, lead, tz, emailCtx, aiEnabled }: Props) {
  const tabs = [
    { value: "activity", label: "Activity", count: lead.activities.length },
    { value: "emails", label: "Emails", count: lead.emails.length },
    { value: "sequences", label: "Sequences", count: lead.enrollments.length },
    { value: "quotes", label: "Quotes", count: lead.quotes.length },
    { value: "samples", label: "Samples", count: lead.samples.length },
    { value: "orders", label: "Orders", count: lead.orders.length },
  ];

  return (
    <Tabs defaultValue="activity">
      <TabsList className="w-full justify-start overflow-x-auto">
        {tabs.map((t) => (
          <TabsTrigger key={t.value} value={t.value} className="gap-1.5">
            {t.label}
            {t.count > 0 && <span className="text-xs text-muted-foreground tabular-nums">{t.count}</span>}
          </TabsTrigger>
        ))}
      </TabsList>

      <Card className="mt-3">
        <CardContent>
          <TabsContent value="activity">
            <ActivityTimeline activities={lead.activities} tz={tz} />
          </TabsContent>

          <TabsContent value="emails">
            {lead.emails.length ? (
              <ul className="flex flex-col divide-y">
                {lead.emails.map((e) => (
                  <li key={e.id} className={cn("py-3", e.direction === "IN" && !e.readAt && "-mx-3 rounded-md bg-raised px-3")}>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <Badge
                        variant={e.direction === "IN" ? "default" : "secondary"}
                        className={cn(e.direction === "IN" && !e.readAt && "text-gold")}
                      >
                        {e.direction === "IN" ? (e.readAt ? "Reply" : "New reply") : e.isTest ? "Test" : "Sent"}
                      </Badge>
                      <span className="font-medium">{e.subject}</span>
                      <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                        {formatDateTime(e.sentAt ?? e.receivedAt ?? e.createdAt, tz)} · {title(e.status)}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-3 text-sm whitespace-pre-wrap text-muted-foreground">{e.bodyText}</p>
                    {e.error && <p className="mt-1 text-xs text-destructive">{e.error}</p>}
                    {e.direction === "IN" && (
                      <div className="mt-2">
                        {aiEnabled ? (
                          <DraftReplyButton ws={ws} leadId={lead.id} businessName={lead.businessName} emailId={e.id} ctx={emailCtx} />
                        ) : (
                          <p className="text-xs text-muted-foreground">{AI_DISABLED_TEXT} (Draft reply)</p>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon={Mail} title="No emails yet"> Use “Send email” above, or enroll the lead in a sequence.</Empty>
            )}
          </TabsContent>

          <TabsContent value="sequences">
            {lead.enrollments.length ? (
              <ul className="flex flex-col divide-y">
                {lead.enrollments.map((en) => (
                  <li key={en.id} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                    <span className="font-medium">{en.sequence.name}</span>
                    <Badge variant="secondary">{title(en.status)}</Badge>
                    <span className="text-xs text-muted-foreground">
                      Step {Math.min(en.currentStep + 1, en.sequence._count.steps)} of {en.sequence._count.steps}
                      {en.status === "ACTIVE" && en.nextRunAt ? ` · next ${formatDateTime(en.nextRunAt, tz)}` : ""}
                      {en.stopReason ? ` · ${en.stopReason}` : ""}
                    </span>
                    <span className="ml-auto">
                      <EnrollmentControls ws={ws} id={en.id} status={en.status} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon={Repeat} title="Not in a sequence"> Use “Enroll in sequence” above, or enroll in bulk from the leads table.</Empty>
            )}
          </TabsContent>

          <TabsContent value="quotes">
            {lead.quotes.length ? (
              <ul className="flex flex-col divide-y">
                {lead.quotes.map((q) => (
                  <li key={q.id} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                    <Link href={`/${ws}/quotes/${q.id}`} className="rounded-sm font-medium hover:text-gold hover:underline">
                      {q.number}
                    </Link>
                    <QuoteStatusPill status={q.status} />
                    <span className="text-xs text-muted-foreground tabular-nums">{formatDate(q.createdAt, tz)}</span>
                    <span className="ml-auto tabular-nums">{formatUsd(q.totalUsd)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon={FileText} title="No quotes yet"> Use “Create quote” above.</Empty>
            )}
          </TabsContent>

          <TabsContent value="samples">
            {lead.samples.length ? (
              <ul className="flex flex-col divide-y">
                {lead.samples.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                    <span className="font-medium">{s.product}</span>
                    <span className="text-muted-foreground">
                      {[s.courier, s.trackingNumber].filter(Boolean).join(" · ")}
                    </span>
                    <span className="ml-auto text-xs text-muted-foreground">
                      {s.deliveredAt ? `Delivered ${formatDate(s.deliveredAt, tz)}` : s.sentAt ? `Sent ${formatDate(s.sentAt, tz)} · in transit` : "Not sent"}
                    </span>
                    {s.feedback && <p className="w-full text-xs whitespace-pre-wrap text-muted-foreground">Feedback: {s.feedback}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon={Package} title="No samples yet"> Use “Mark sample sent” above; delivery and feedback are on the Samples page.</Empty>
            )}
          </TabsContent>

          <TabsContent value="orders">
            {lead.orders.length ? (
              <ul className="flex flex-col divide-y">
                {lead.orders.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                    <Link href={`/${ws}/orders/${o.id}`} className="rounded-sm font-medium hover:text-gold hover:underline">
                      {o.number}
                    </Link>
                    <OrderStatusPill status={o.status} />
                    <span className="ml-auto tabular-nums">{formatUsd(o.totalUsd)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon={ShoppingBag} title="No orders yet"> Use “Create order” above, or create one from an accepted quote.</Empty>
            )}
          </TabsContent>
        </CardContent>
      </Card>
    </Tabs>
  );
}
