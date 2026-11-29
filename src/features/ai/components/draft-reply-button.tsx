"use client";

import { useState, useTransition } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { draftReply } from "@/features/ai/actions";
import type { SendContext } from "@/features/email/send";
import { ComposeEmailDialog, type ComposeDraft } from "@/features/email/components/compose-email-dialog";

/** Drafts a reply with AI and opens it in the compose dialog. Never sends by itself. */
export function DraftReplyButton({ ws, leadId, businessName, emailId, ctx }: { ws: string; leadId: string; businessName: string; emailId: string; ctx: SendContext }) {
  const [draft, setDraft] = useState<ComposeDraft | null>(null);
  const [pending, start] = useTransition();

  const run = () =>
    start(async () => {
      const res = await draftReply(ws, emailId);
      if (!res.ok) return void toast.error(res.error);
      setDraft({ ...res.data, replyToEmailId: emailId });
    });

  return (
    <>
      <Button size="sm" variant="outline" onClick={run} disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} Draft reply
      </Button>
      {draft && <ComposeEmailDialog ws={ws} leadId={leadId} businessName={businessName} ctx={ctx} draft={draft} onClosed={() => setDraft(null)} />}
    </>
  );
}
