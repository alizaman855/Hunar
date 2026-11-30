import { Ban } from "lucide-react";
import type { RenderResult } from "@/features/email/render";
import { cn } from "@/lib/utils";

type Props = {
  fromName: string;
  fromAddress: string;
  to: string | null;
  rendered: RenderResult;
  unsubscribeText: string;
  className?: string;
};

/** What the recipient will see: headers, body and the appended unsubscribe line. */
export function EmailPreview({ fromName, fromAddress, to, rendered, unsubscribeText, className }: Props) {
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {(rendered.blockers.length > 0 || rendered.warnings.length > 0) && (
        <ul className="flex flex-col gap-1.5 text-sm" aria-live="polite">
          {rendered.blockers.map((b) => (
            <li key={b} className="flex gap-2 rounded-md border border-border bg-card px-3 py-2 text-destructive">
              <Ban className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{b}</span>
            </li>
          ))}
          {rendered.warnings.map((w) => (
            <li key={w} className="flex gap-2 rounded-md border border-border bg-card px-3 py-2 text-foreground">
              <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-status-replied" />
              <span>{w}</span>
            </li>
          ))}
        </ul>
      )}

      {/* The frame (header strip) uses ledger tokens. The body below is a deliberate exception to the
          token rule: it simulates the buyer's mail client, which shows our email on a white page with
          dark ink (render.ts sends it that way), so its colors stay literal in both themes. */}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <dl className="grid grid-cols-[4rem_1fr] gap-x-2 gap-y-1 border-b border-border px-4 py-3 text-xs">
          <dt className="text-muted-foreground">From</dt>
          <dd className="min-w-0 truncate">
            {fromName} &lt;{fromAddress}&gt;
          </dd>
          <dt className="text-muted-foreground">To</dt>
          <dd className="min-w-0 truncate">{to ?? <span className="text-destructive">no email address</span>}</dd>
          <dt className="text-muted-foreground">Subject</dt>
          <dd className="min-w-0 font-semibold break-words">
            {rendered.subject || <span className="font-normal text-subtle">(no subject)</span>}
          </dd>
        </dl>
        <div className="max-h-[50vh] overflow-y-auto bg-[#ffffff] px-4 py-4 font-[Arial,Helvetica,sans-serif] text-sm leading-relaxed text-[#222222]">
          <div className="break-words whitespace-pre-wrap">{rendered.body || <span className="text-[#999999]">(empty)</span>}</div>
          {unsubscribeText.trim() && <p className="mt-6 text-xs text-[#888888]">{unsubscribeText}</p>}
        </div>
      </div>
    </div>
  );
}
