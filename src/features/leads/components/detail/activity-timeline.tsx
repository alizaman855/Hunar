import type { ActivityType } from "@prisma/client";
import { ArrowRightLeft, FileText, Mail, MailOpen, MessageCircle, NotebookPen, Package, Phone, Send } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { ADMIN_ACTOR } from "@/lib/session";
import { ACTIVITY_LABEL } from "@/features/leads/constants";
import type { LeadDetail } from "@/features/leads/queries";

const ICON: Record<ActivityType, React.ComponentType<{ className?: string }>> = {
  DM_SENT: Send,
  EMAIL_SENT: Mail,
  EMAIL_REPLY: MailOpen,
  WHATSAPP: MessageCircle,
  CALL: Phone,
  NOTE: NotebookPen,
  STATUS_CHANGE: ArrowRightLeft,
  QUOTE_SENT: FileText,
  SAMPLE_SENT: Package,
};

/** "admin" = you in the app; null = automation (cron, import jobs); older rows may hold an email. */
function actorLabel(actor: string | null): string {
  if (!actor) return "system";
  if (actor === ADMIN_ACTOR) return "you";
  return actor.split("@")[0] ?? actor;
}

export function ActivityTimeline({ activities, tz }: { activities: LeadDetail["activities"]; tz: string }) {
  if (!activities.length) {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <span className="inline-flex size-10 items-center justify-center rounded-full border border-border">
          <NotebookPen className="size-[18px] text-muted-foreground" aria-hidden />
        </span>
        <div>
          <h3 className="type-section-title">No activity yet</h3>
          <p className="mt-1 max-w-[320px] text-sm text-muted-foreground">Logged DMs, calls, emails and status changes appear here.</p>
        </div>
      </div>
    );
  }

  return (
    <ol className="relative flex flex-col gap-4 before:absolute before:top-2 before:bottom-2 before:left-[15px] before:w-px before:bg-border">
      {activities.map((a) => {
        const Icon = ICON[a.type];
        return (
          <li key={a.id} className="relative flex gap-3">
            <span className="z-10 grid size-8 shrink-0 place-items-center rounded-full border border-border bg-card">
              <Icon className="size-4 text-muted-foreground" />
            </span>
            <div className="min-w-0 flex-1 pt-1">
              <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <span className="font-medium">{ACTIVITY_LABEL[a.type]}</span>
                <time dateTime={a.createdAt.toISOString()} className="text-xs text-muted-foreground tabular-nums">
                  {formatDateTime(a.createdAt, tz)}
                </time>
                <span className="text-xs text-muted-foreground">· {actorLabel(a.createdByEmail)}</span>
              </p>
              {a.content && <p className="mt-0.5 text-sm whitespace-pre-wrap text-muted-foreground">{a.content}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
