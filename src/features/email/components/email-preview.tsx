import { AlertTriangle, Ban } from "lucide-react";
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
            <li key={b} className="flex gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive">
              <Ban className="mt-0.5 size-4 shrink-0" />
              <span>{b}</span>
            </li>
          ))}
          {rendered.warnings.map((w) => (
            <li
              key={w}
              className="flex gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-amber-800 dark:text-amber-300"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>{w}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="overflow-hidden rounded-lg border bg-white text-[#222] shadow-xs dark:border-white/10">
        <dl className="grid grid-cols-[4rem_1fr] gap-x-2 gap-y-1 border-b border-black/10 bg-black/[0.03] px-4 py-3 text-xs">
          <dt className="text-black/50">From</dt>
          <dd className="truncate">
            {fromName} &lt;{fromAddress}&gt;
          </dd>
          <dt className="text-black/50">To</dt>
          <dd className="truncate">{to ?? <span className="text-red-600">no email address</span>}</dd>
          <dt className="text-black/50">Subject</dt>
          <dd className="font-semibold">{rendered.subject || <span className="font-normal text-black/40">(no subject)</span>}</dd>
        </dl>
        <div className="max-h-[50vh] overflow-y-auto px-4 py-4 font-[Arial,Helvetica,sans-serif] text-sm leading-relaxed">
          <div className="whitespace-pre-wrap">{rendered.body || <span className="text-black/40">(empty)</span>}</div>
          {unsubscribeText.trim() && <p className="mt-6 text-xs text-[#888]">{unsubscribeText}</p>}
        </div>
      </div>
    </div>
  );
}
