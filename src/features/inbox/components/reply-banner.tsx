"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck, Loader2, MailOpen } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { markRepliesRead } from "@/features/inbox/actions";

/** Shown on a lead with replies not yet handled in the CRM. */
export function ReplyBanner({ ws, leadId, count, latest }: { ws: string; leadId: string; count: number; latest: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (!count) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-tone-ochre/30 bg-tone-ochre-soft px-4 py-3">
      <MailOpen className="size-5 shrink-0 text-tone-ochre" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">
          {count === 1 ? "New reply" : `${count} new replies`} — any sequence for this lead has been stopped.
        </p>
        <p className="truncate text-sm text-muted-foreground">{latest}</p>
      </div>
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await markRepliesRead(ws, leadId);
            if (!res.ok) toast.error(res.error);
            router.refresh();
          })
        }
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : <CheckCheck className="size-4" />} Mark as handled
      </Button>
    </div>
  );
}
