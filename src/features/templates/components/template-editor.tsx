"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, FlaskConical, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import type { TemplateCategory } from "@prisma/client";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusDot } from "@/components/ui/status-dot";
import { Textarea } from "@/components/ui/textarea";
import { sendTestEmail } from "@/features/email/actions";
import { renderTemplate, type TemplateVars } from "@/features/email/render";
import { EmailPreview } from "@/features/email/components/email-preview";
import { insertAtCursor, VariableChips } from "@/features/email/components/variable-chips";
import { createTemplate, setTemplateArchived, updateTemplate } from "@/features/templates/actions";
import type { PreviewLead } from "@/features/templates/queries";
import { TEMPLATE_CATEGORIES, TEMPLATE_CATEGORY_LABEL } from "@/features/templates/schemas";

type Props = {
  ws: string;
  template: { id: string; name: string; category: TemplateCategory; subject: string; body: string; archived: boolean; usedInSteps: number } | null;
  leads: PreviewLead[];
  fromName: string;
  fromAddress: string;
  signature: string;
  unsubscribeText: string;
  configured: boolean;
};

const SAMPLE = "__sample";
const SAMPLE_VARS = {
  contactPerson: "James",
  businessName: "Iron Fist Boxing",
  productInterest: "boxing gloves",
  personalLine: "Loved the new fight-night reel on your page.",
};

export function TemplateEditor({ ws, template, leads, fromName, fromAddress, signature, unsubscribeText, configured }: Props) {
  const router = useRouter();
  const [name, setName] = useState(template?.name ?? "");
  const [category, setCategory] = useState<TemplateCategory>(template?.category ?? "FIRST_TOUCH");
  const [subject, setSubject] = useState(template?.subject ?? "");
  const [body, setBody] = useState(template?.body ?? "Hi {{contactPerson}},\n\n{{personalLine}}\n\n\n\n{{signature}}");
  const [leadId, setLeadId] = useState<string>(leads[0]?.id ?? SAMPLE);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [saving, startSave] = useTransition();
  const [testing, startTest] = useTransition();
  const [archiving, startArchive] = useTransition();
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const [lastFocus, setLastFocus] = useState<"subject" | "body">("body");

  const dirty =
    !template || name !== template.name || category !== template.category || subject !== template.subject || body !== template.body;

  const lead = leads.find((l) => l.id === leadId) ?? null;
  const vars: TemplateVars = useMemo(() => ({ ...(lead ?? SAMPLE_VARS), signature }), [lead, signature]);
  const rendered = useMemo(() => renderTemplate({ subject, body }, vars), [subject, body, vars]);

  const insert = (token: string) =>
    lastFocus === "subject"
      ? insertAtCursor(subjectRef.current, subject, token, setSubject)
      : insertAtCursor(bodyRef.current, body, token, setBody);

  const save = () =>
    startSave(async () => {
      const input = { name, category, subject, body };
      const res = template ? await updateTemplate(ws, template.id, input) : await createTemplate(ws, input);
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        return void toast.error(res.error);
      }
      setErrors({});
      toast.success(template ? "Template saved" : "Template created");
      if (!template && res.data && "id" in res.data) router.replace(`/${ws}/outreach/templates/${res.data.id}`);
      else router.refresh();
    });

  const sendTest = () =>
    startTest(async () => {
      const res = await sendTestEmail(ws, { subject, body, templateId: template?.id ?? null, leadId: lead?.id ?? null });
      if (!res.ok) return void toast.error(res.error);
      toast.success(`Test sent to ${res.data.to}`, { description: "Check the inbox (and Spam, the first time)." });
    });

  const toggleArchive = () =>
    template &&
    startArchive(async () => {
      const res = await setTemplateArchived(ws, template.id, !template.archived);
      if (!res.ok) return void toast.error(res.error);
      toast.success(template.archived ? "Template restored" : "Template archived");
      router.refresh();
    });

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card>
        <CardHeader>
          <CardTitle>Template</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {template?.archived && (
            <Alert>
              <AlertDescription>This template is archived and hidden from the compose dialog.</AlertDescription>
            </Alert>
          )}
          <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
            <div className="grid gap-1.5">
              <Label htmlFor="t-name">Name</Label>
              <Input id="t-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="First touch" />
              {errors.name && <p className="text-xs text-destructive">{errors.name[0]}</p>}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="t-category">Category</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as TemplateCategory)}>
                <SelectTrigger id="t-category" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TEMPLATE_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {TEMPLATE_CATEGORY_LABEL[c]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="t-subject">Subject</Label>
            <Input
              id="t-subject"
              ref={subjectRef}
              value={subject}
              onFocus={() => setLastFocus("subject")}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="{{productInterest}} for {{businessName}}"
            />
            {errors.subject && <p className="text-xs text-destructive">{errors.subject[0]}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="t-body">Body</Label>
            <VariableChips onInsert={insert} />
            <Textarea
              id="t-body"
              ref={bodyRef}
              rows={16}
              value={body}
              onFocus={() => setLastFocus("body")}
              onChange={(e) => setBody(e.target.value)}
              className="font-mono text-[13px] leading-relaxed"
            />
            {errors.body && <p className="text-xs text-destructive">{errors.body[0]}</p>}
            <p className="text-xs text-muted-foreground">
              Plain text. Blank lines become paragraphs. The unsubscribe line is added automatically.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={save} disabled={saving || !dirty}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {template ? "Save" : "Create template"}
            </Button>
            {template && (
              <Button variant="outline" onClick={toggleArchive} disabled={archiving}>
                {template.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
                {template.archived ? "Restore" : "Archive"}
              </Button>
            )}
            {template && template.usedInSteps > 0 && (
              <span className="text-xs text-muted-foreground">
                Used in {template.usedInSteps} sequence step{template.usedInSteps === 1 ? "" : "s"}
              </span>
            )}
            {dirty && template && (
              <StatusDot dotClassName="bg-gold-fill" className="text-xs">
                Unsaved changes
              </StatusDot>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="gap-3 sm:flex sm:items-center sm:justify-between">
          <CardTitle>Preview</CardTitle>
          <Select value={leadId} onValueChange={setLeadId}>
            <SelectTrigger className="w-full sm:w-64" aria-label="Preview with lead">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={SAMPLE}>Sample data (Iron Fist Boxing)</SelectItem>
              {leads.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.businessName}
                  {l.contactPerson ? ` · ${l.contactPerson}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent className="grid gap-3">
          <EmailPreview
            fromName={fromName}
            fromAddress={fromAddress}
            to={lead ? lead.email : "james@ironfist.co.uk"}
            rendered={rendered}
            unsubscribeText={unsubscribeText}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={sendTest} disabled={testing || !configured}>
              {testing ? <Loader2 className="size-4 animate-spin" /> : <FlaskConical className="size-4" />}
              Send test to myself
            </Button>
            <span className="text-xs text-muted-foreground">
              {configured
                ? `Sends this preview to ${fromAddress}. Uses what's on screen, saved or not.`
                : "Add SMTP_PASS (Gmail App password) to .env and restart to enable sending."}
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
