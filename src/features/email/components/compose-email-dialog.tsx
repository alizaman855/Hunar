"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, FlaskConical, Loader2, Mail, Paperclip, Send } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { queueEmail, sendTestEmail } from "@/features/email/actions";
import { renderTemplate } from "@/features/email/render";
import type { SendContext } from "@/features/email/send";
import { EmailPreview } from "@/features/email/components/email-preview";
import { startUndoableSend } from "@/features/email/components/undo-send";
import { insertAtCursor, VariableChips } from "@/features/email/components/variable-chips";
import { TEMPLATE_CATEGORY_LABEL } from "@/features/templates/schemas";
import { cn } from "@/lib/utils";

/**
 * A prefilled email that opens without a trigger button: an AI reply draft (threads onto
 * the inbound email) or "Email quote" (attaches the quote PDF).
 */
export type ComposeDraft = {
  subject: string;
  body: string;
  replyToEmailId?: string | null;
  templateId?: string | null;
  quote?: { id: string; number: string } | null;
};

type Props = { ws: string; leadId: string; businessName: string; ctx: SendContext; draft?: ComposeDraft; onClosed?: () => void };

export function ComposeEmailDialog({ ws, leadId, businessName, ctx, draft, onClosed }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(Boolean(draft));
  const firstTemplate = draft ? undefined : (ctx.templates.find((t) => t.category === "FIRST_TOUCH") ?? ctx.templates[0]);
  const [templateId, setTemplateId] = useState<string | null>(draft ? (draft.templateId ?? null) : (firstTemplate?.id ?? null));
  const [subject, setSubject] = useState(draft?.subject ?? firstTemplate?.subject ?? "");
  const [body, setBody] = useState(draft?.body ?? firstTemplate?.body ?? "");
  const [sending, startSend] = useTransition();
  const [testing, startTest] = useTransition();
  const idempotencyKey = useRef<string>("");
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const rendered = useMemo(() => renderTemplate({ subject, body }, ctx.vars), [subject, body, ctx.vars]);
  const limitReached = ctx.sentToday >= ctx.dailyLimit;
  const canSend = !ctx.block && ctx.configured && !limitReached && rendered.blockers.length === 0;

  function onOpenChange(next: boolean) {
    // A fresh key per compose: one compose → at most one email, however many clicks.
    if (next) idempotencyKey.current = crypto.randomUUID();
    setOpen(next);
    if (!next) onClosed?.();
  }

  function pickTemplate(id: string) {
    const t = ctx.templates.find((x) => x.id === id);
    if (!t) return;
    setTemplateId(t.id);
    setSubject(t.subject);
    setBody(t.body);
  }

  const send = () =>
    startSend(async () => {
      idempotencyKey.current ||= crypto.randomUUID(); // a draft opens without onOpenChange
      const res = await queueEmail(ws, leadId, {
        templateId,
        subject,
        body,
        idempotencyKey: idempotencyKey.current,
        replyToEmailId: draft?.replyToEmailId ?? null,
        quoteId: draft?.quote?.id ?? null,
      });
      if (!res.ok) return void toast.error(res.error);
      onOpenChange(false);
      startUndoableSend({
        ws,
        id: res.data.id,
        to: ctx.toEmail ?? businessName,
        seconds: ctx.undoSeconds,
        onSettled: () => router.refresh(),
      });
    });

  const sendTest = () =>
    startTest(async () => {
      const res = await sendTestEmail(ws, { subject, body, templateId, leadId, quoteId: draft?.quote?.id ?? null });
      if (!res.ok) return void toast.error(res.error);
      toast.success(`Test sent to ${res.data.to}`);
    });

  const counter = (
    <span className={cn("text-xs tabular-nums", limitReached ? "font-medium text-destructive" : "text-muted-foreground")}>
      {ctx.sentToday} of {ctx.dailyLimit} sent today
    </span>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {!draft && (
        <DialogTrigger asChild>
          <Button size="sm" variant="outline">
            <Mail className="size-4" /> Send email
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>{draft?.quote ? `Email quote ${draft.quote.number}` : draft ? `Reply to ${businessName}` : `Email ${businessName}`}</DialogTitle>
          <DialogDescription>
            From {ctx.fromName} &lt;{ctx.fromAddress}&gt; · goes out {ctx.undoSeconds}s after you press Send (you can undo).
          </DialogDescription>
        </DialogHeader>

        {ctx.block && (
          <Alert variant="destructive">
            <Ban className="size-4" />
            <AlertTitle>This lead can&apos;t be emailed</AlertTitle>
            <AlertDescription>{ctx.block.message}</AlertDescription>
          </Alert>
        )}
        {!ctx.configured && (
          <Alert>
            <AlertTitle>Email isn&apos;t set up yet</AlertTitle>
            <AlertDescription>Add the Gmail App password as SMTP_PASS in .env and restart the server.</AlertDescription>
          </Alert>
        )}
        {limitReached && !ctx.block && (
          <Alert>
            <AlertTitle>Daily limit reached</AlertTitle>
            <AlertDescription>
              {ctx.sentToday} of {ctx.dailyLimit} emails sent today. Sending is blocked until tomorrow (or raise the limit in Settings).
            </AlertDescription>
          </Alert>
        )}

        <Tabs defaultValue="edit" className="lg:hidden">
          <TabsList className="w-full">
            <TabsTrigger value="edit" className="flex-1">
              Edit
            </TabsTrigger>
            <TabsTrigger value="preview" className="flex-1">
              Preview
              {rendered.blockers.length + rendered.warnings.length > 0 && (
                <span role="img" aria-label="Has warnings" className="size-2 rounded-full bg-status-replied" />
              )}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="edit">{editor()}</TabsContent>
          <TabsContent value="preview">{preview()}</TabsContent>
        </Tabs>
        <div className="hidden gap-6 lg:grid lg:grid-cols-2">
          {editor()}
          {preview()}
        </div>

        <DialogFooter className="gap-2 sm:items-center sm:justify-between">
          {counter}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={sendTest} disabled={testing || !ctx.configured}>
              {testing ? <Loader2 className="size-4 animate-spin" /> : <FlaskConical className="size-4" />}
              Send test to myself
            </Button>
            <Button onClick={send} disabled={!canSend || sending}>
              {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              Send
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  function editor() {
    return (
      <div className="grid content-start gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="c-template">Template</Label>
          <Select value={templateId ?? undefined} onValueChange={pickTemplate}>
            <SelectTrigger id="c-template" className="w-full">
              <SelectValue placeholder={ctx.templates.length ? "Choose a template" : "No templates yet"} />
            </SelectTrigger>
            <SelectContent>
              {ctx.templates.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name} · {TEMPLATE_CATEGORY_LABEL[t.category]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="c-subject">Subject</Label>
          <Input id="c-subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="c-body">Body</Label>
          <VariableChips onInsert={(token) => insertAtCursor(bodyRef.current, body, token, setBody)} />
          <Textarea
            id="c-body"
            ref={bodyRef}
            rows={14}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="font-mono text-[13px] leading-relaxed"
          />
          <p className="text-xs text-muted-foreground">Edits here apply to this email only, not the template.</p>
          {draft?.quote && (
            <p className="inline-flex w-fit items-center gap-1.5 rounded-sm border px-2 py-1 text-xs text-muted-foreground">
              <Paperclip className="size-3.5" aria-hidden /> {draft.quote.number}.pdf attached
            </p>
          )}
        </div>
      </div>
    );
  }

  function preview() {
    return (
      <EmailPreview
        fromName={ctx.fromName}
        fromAddress={ctx.fromAddress}
        to={ctx.toEmail}
        rendered={rendered}
        unsubscribeText={ctx.unsubscribeText}
      />
    );
  }
}
