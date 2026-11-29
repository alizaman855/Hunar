"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { logActivity } from "@/features/leads/actions";
import type { LoggableActivity } from "@/features/leads/constants";

const COPY: Record<LoggableActivity, { title: string; description: string; placeholder: string; done: string }> = {
  DM_SENT: {
    title: "Log Instagram DM",
    description: "Records the DM and schedules the next follow-up in 3 days.",
    placeholder: "What did you send? (optional)",
    done: "DM logged",
  },
  WHATSAPP: {
    title: "Log WhatsApp",
    description: "Records the message and schedules the next follow-up in 3 days.",
    placeholder: "Message or summary (optional)",
    done: "WhatsApp logged",
  },
  CALL: {
    title: "Log call",
    description: "Records the call on the timeline.",
    placeholder: "What was discussed? (optional)",
    done: "Call logged",
  },
  NOTE: { title: "Add note", description: "Visible on this lead's timeline.", placeholder: "Write a note…", done: "Note added" },
};

type Props = {
  ws: string;
  leadId: string;
  type: LoggableActivity | null;
  onClose: () => void;
};

export function LogActivityDialog({ ws, leadId, type, onClose }: Props) {
  const [content, setContent] = useState("");
  const [pending, startTransition] = useTransition();
  const copy = type ? COPY[type] : null;

  const submit = () =>
    type &&
    startTransition(async () => {
      const res = await logActivity(ws, leadId, { type, content: content.trim() || undefined });
      if (!res.ok) return void toast.error(res.error);
      toast.success(COPY[type].done);
      setContent("");
      onClose();
    });

  return (
    <Dialog open={type !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        {copy && (
          <>
            <DialogHeader>
              <DialogTitle>{copy.title}</DialogTitle>
              <DialogDescription>{copy.description}</DialogDescription>
            </DialogHeader>
            <form
              className="grid gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <Label htmlFor="activity-content" className="sr-only">
                Details
              </Label>
              <Textarea
                id="activity-content"
                rows={4}
                value={content}
                placeholder={copy.placeholder}
                onChange={(e) => setContent(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
                }}
                autoFocus
              />
            </form>
            <DialogFooter>
              <Button variant="outline" onClick={onClose} disabled={pending}>
                Cancel
              </Button>
              <Button onClick={submit} disabled={pending || (type === "NOTE" && !content.trim())}>
                {pending && <Loader2 className="size-4 animate-spin" />} Save
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
