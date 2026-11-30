"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { markAllRepliesRead } from "@/features/inbox/actions";

export type NotificationReply = {
  id: string;
  subject: string;
  snippet: string;
  from: string;
  leadId: string;
  businessName: string;
  wsSlug: string;
};

type Props = { replies: NotificationReply[]; total: number; unassigned: number; slug: string };

export function NotificationsMenu({ replies, total, unassigned, slug }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const count = total + unassigned;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications${count ? `: ${count} new` : ""}`}>
          <Bell className="size-4" />
          {count > 0 && (
            <span className="absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] leading-4 font-semibold text-primary-foreground tabular-nums md:top-0.5 md:right-0.5">
              {count > 99 ? "99+" : count}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel className="flex items-center justify-between">
          Replies waiting {total > 0 && <span className="text-xs font-normal text-muted-foreground">{total}</span>}
        </DropdownMenuLabel>
        {replies.length === 0 && <p className="px-2 py-3 text-sm text-muted-foreground">No new replies.</p>}
        {replies.map((r) => (
          <DropdownMenuItem key={r.id} asChild className="flex-col items-start gap-0.5">
            <Link href={`/${r.wsSlug}/leads/${r.leadId}`}>
              <span className="w-full truncate text-sm font-medium">{r.businessName}</span>
              <span className="w-full truncate text-xs text-muted-foreground">{r.snippet || r.subject}</span>
            </Link>
          </DropdownMenuItem>
        ))}
        {total > 0 && (
          <DropdownMenuItem
            disabled={pending}
            onSelect={(e) => {
              e.preventDefault();
              start(async () => {
                await markAllRepliesRead();
                router.refresh();
              });
            }}
          >
            <CheckCheck className="size-4" /> Mark all as handled
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={`/${slug}/outreach/unassigned`}>
            <Inbox className="size-4" /> Unassigned inbox
            {unassigned > 0 && <span className="ml-auto text-xs tabular-nums text-gold">{unassigned}</span>}
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
