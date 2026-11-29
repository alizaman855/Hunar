"use client";

import { ExternalLink } from "lucide-react";
import type { LeadDetail } from "@/features/leads/queries";
import { toDateInputValue } from "@/lib/dates";
import { formatCompact, formatDate, formatUsd, relativeDue } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CHANNEL_LABEL,
  CHANNELS,
  LEAD_SOURCE_LABEL,
  LEAD_SOURCES,
  LEAD_TYPE_LABEL,
  LEAD_TYPES,
} from "@/features/leads/constants";
import type { LeadField } from "@/features/leads/schemas";
import { EditableField } from "@/features/leads/components/detail/editable-field";
import { useSaveField } from "@/features/leads/components/detail/use-save-field";
import { cn } from "@/lib/utils";
import { PersonalLineCard } from "@/features/ai/components/personal-line-card";

type Props = { ws: string; lead: LeadDetail; tz: string; aiEnabled: boolean };

const ext = (href: string, text: string) => (
  <a
    href={href}
    target="_blank"
    rel="noreferrer"
    onClick={(e) => e.stopPropagation()}
    className="inline-flex items-center gap-1 text-gold hover:underline"
  >
    {text}
    <ExternalLink className="size-3" />
  </a>
);

export function LeadFields({ ws, lead, tz, aiEnabled }: Props) {
  const saveField = useSaveField(ws, lead.id);
  const save = (field: LeadField) => (value: unknown) => saveField({ [field]: value });
  const due = relativeDue(lead.nextFollowUpAt, tz);

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader className="pb-0">
          <CardTitle className="text-sm">Contact</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="divide-y divide-border/60">
            <EditableField label="Contact person" kind="text" value={lead.contactPerson} onSave={save("contactPerson")} />
            <EditableField
              label="Email"
              kind="email"
              value={lead.email}
              onSave={save("email")}
              display={lead.email ? ext(`mailto:${lead.email}`, lead.email) : undefined}
            />
            <EditableField
              label="Instagram"
              kind="text"
              value={lead.instagram ? `@${lead.instagram}` : null}
              placeholder="@handle or URL"
              onSave={save("instagram")}
              display={lead.instagram ? ext(`https://instagram.com/${lead.instagram}`, `@${lead.instagram}`) : undefined}
            />
            <EditableField
              label="Website"
              kind="url"
              value={lead.website}
              onSave={save("website")}
              display={lead.website ? ext(lead.website, lead.websiteDomain ?? lead.website) : undefined}
            />
            <EditableField
              label="Phone / WhatsApp"
              kind="tel"
              value={lead.phone}
              placeholder="+44 7911 123456"
              onSave={save("phone")}
            />
            <EditableField label="Country" kind="country" value={lead.country} onSave={save("country")} />
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-0">
          <CardTitle className="text-sm">Business</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="divide-y divide-border/60">
            <EditableField label="Type" kind="enum" value={lead.type} options={LEAD_TYPES} labels={LEAD_TYPE_LABEL} onSave={save("type")} />
            <EditableField label="Source" kind="enum" value={lead.source} options={LEAD_SOURCES} labels={LEAD_SOURCE_LABEL} onSave={save("source")} />
            <EditableField
              label="Channel"
              kind="enum"
              value={lead.primaryChannel}
              options={CHANNELS}
              labels={CHANNEL_LABEL}
              nullable
              onSave={save("primaryChannel")}
            />
            <EditableField
              label="Followers"
              kind="number"
              value={lead.followers}
              onSave={save("followers")}
              display={lead.followers !== null ? formatCompact(lead.followers) : undefined}
            />
            <EditableField label="Product interest" kind="text" value={lead.productInterest} onSave={save("productInterest")} />
            <EditableField label="Quantity (pcs)" kind="number" value={lead.estimatedQty} onSave={save("estimatedQty")} />
            <EditableField
              label="Quoted price"
              kind="number"
              value={lead.quotedPriceUsd}
              onSave={save("quotedPriceUsd")}
              display={lead.quotedPriceUsd !== null ? `${formatUsd(lead.quotedPriceUsd)} / pc` : undefined}
            />
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-0">
          <CardTitle className="text-sm">Pipeline</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="divide-y divide-border/60">
            <EditableField
              label="Next follow-up"
              kind="date"
              value={toDateInputValue(lead.nextFollowUpAt, tz)}
              onSave={save("nextFollowUpAt")}
              display={
                lead.nextFollowUpAt ? (
                  <span className={cn(due?.overdue && "font-medium text-destructive", due?.today && "font-medium text-gold")}>
                    {formatDate(lead.nextFollowUpAt, tz)} · {due?.label}
                  </span>
                ) : undefined
              }
            />
            <EditableField
              label="First contact"
              kind="date"
              value={toDateInputValue(lead.firstContactAt, tz)}
              onSave={save("firstContactAt")}
              display={lead.firstContactAt ? formatDate(lead.firstContactAt, tz) : undefined}
            />
            <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-2 py-1.5 sm:grid-cols-[9rem_minmax(0,1fr)]">
              <dt className="pt-1 text-xs font-medium text-muted-foreground">Last contact</dt>
              <dd className="px-1 py-0.5 text-sm">{formatDate(lead.lastContactAt, tz)}</dd>
            </div>
            {lead.status === "LOST" && (
              <EditableField label="Lost reason" kind="text" value={lead.lostReason} onSave={save("lostReason")} />
            )}
            <EditableField label="Tags" kind="tags" value={lead.tags} onSave={save("tags")} />
            <EditableField
              label="Do not contact"
              kind="boolean"
              value={lead.doNotContact}
              description="Exclude from emails and sequences"
              onSave={save("doNotContact")}
            />
          </dl>
        </CardContent>
      </Card>

      <PersonalLineCard ws={ws} leadId={lead.id} personalLine={lead.personalLine} aiEnabled={aiEnabled} />

      <Card>
        <CardHeader className="pb-0">
          <CardTitle className="text-sm">Notes</CardTitle>
        </CardHeader>
        <CardContent>
          <dl>
            <EditableField
              label="Notes"
              kind="textarea"
              value={lead.notes}
              onSave={save("notes")}
              className="grid-cols-1 sm:grid-cols-1 [&>dt]:sr-only"
              display={lead.notes ? <span className="whitespace-pre-wrap">{lead.notes}</span> : undefined}
            />
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}
