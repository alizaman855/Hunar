"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EyeOff, Inbox, Link2, Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { createLeadFromInbound, dismissInbound, linkInboundToLead } from "@/features/inbox/actions";
import type { LinkableLead, UnassignedRow } from "@/features/inbox/queries";
import { EmptyState } from "@/features/email/components/empty-state";

type Props = {
  rows: UnassignedRow[];
  leads: LinkableLead[];
  workspaces: { id: string; handle: string }[];
  defaultWorkspaceId: string;
  tz: string;
};

/** "Iron Fist Boxing <james@ironfist.co.uk>" → a reasonable business name guess. */
function guessBusiness(row: UnassignedRow): string {
  const domain = row.fromEmail.split("@")[1] ?? "";
  if (domain && !/^(gmail|googlemail|yahoo|hotmail|outlook|live|icloud|aol|proton(mail)?)\./i.test(domain)) {
    const name = domain.split(".")[0] ?? "";
    return name.charAt(0).toUpperCase() + name.slice(1);
  }
  return row.fromName ?? row.fromEmail;
}

export function UnassignedInbox({ rows, leads, workspaces, defaultWorkspaceId, tz }: Props) {
  const router = useRouter();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [linking, setLinking] = useState<UnassignedRow | null>(null);
  const [creating, setCreating] = useState<UnassignedRow | null>(null);
  const [pending, start] = useTransition();
  const [ws, setWs] = useState(defaultWorkspaceId);
  const [businessName, setBusinessName] = useState("");
  const [contactPerson, setContactPerson] = useState("");

  const done = (res: { ok: true; data: { leadId: string; wsSlug: string } } | { ok: false; error: string }) => {
    if (!res.ok) return void toast.error(res.error);
    toast.success("Linked — recorded as a reply on the lead.", {
      action: { label: "Open lead", onClick: () => router.push(`/${res.data.wsSlug}/leads/${res.data.leadId}`) },
    });
    setLinking(null);
    setCreating(null);
    router.refresh();
  };

  if (!rows.length) {
    return (
      <EmptyState
        icon={Inbox}
        title="Nothing unassigned"
        description="Replies that can't be matched to a lead (by thread or sender address) land here."
      />
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
        {rows.map((r) => (
          <li key={r.id} className={cn("flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-raised", r.readAt && "opacity-60")}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setExpanded(expanded === r.id ? null : r.id)}>
                <div className="truncate text-sm font-medium">{r.subject}</div>
                <div className="truncate text-xs text-muted-foreground tabular-nums">
                  {r.fromName ? `${r.fromName} · ` : ""}
                  {r.fromEmail} · {formatDateTime(r.receivedAt, tz)}
                </div>
              </button>
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="outline" onClick={() => setLinking(r)}>
                  <Link2 className="size-4" /> Link to lead
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setBusinessName(guessBusiness(r));
                    setContactPerson(r.fromName ?? "");
                    setCreating(r);
                  }}
                >
                  <UserPlus className="size-4" /> Create lead
                </Button>
                {!r.readAt && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        const res = await dismissInbound(r.id);
                        if (!res.ok) toast.error(res.error);
                        router.refresh();
                      })
                    }
                  >
                    <EyeOff className="size-4" /> Dismiss
                  </Button>
                )}
              </div>
            </div>
            <pre
              className={cn(
                "overflow-hidden rounded-md border border-border bg-background p-3 font-sans text-sm break-words whitespace-pre-wrap",
                expanded === r.id ? "max-h-[60vh] overflow-y-auto" : "max-h-16",
              )}
            >
              {r.bodyText || "(no text)"}
            </pre>
          </li>
        ))}
      </ul>

      <Dialog open={linking !== null} onOpenChange={(o) => !o && setLinking(null)}>
        <DialogContent className="p-0 sm:max-w-lg">
          <DialogHeader className="px-4 pt-4">
            <DialogTitle>Link to a lead</DialogTitle>
            <DialogDescription>From {linking?.fromEmail}. It&apos;s recorded as a reply: status → Replied, sequences stop.</DialogDescription>
          </DialogHeader>
          <Command>
            <CommandInput placeholder="Search leads by name or email…" />
            <CommandList className="max-h-80">
              <CommandEmpty>No leads found.</CommandEmpty>
              <CommandGroup>
                {leads.map((l) => (
                  <CommandItem
                    key={l.id}
                    value={`${l.businessName} ${l.email ?? ""} ${l.contactPerson ?? ""} ${l.id}`}
                    disabled={pending}
                    onSelect={() => linking && start(async () => done(await linkInboundToLead(linking.id, l.id)))}
                  >
                    <div className="min-w-0">
                      <div className="truncate">{l.businessName}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        @{l.workspace.handle}
                        {l.email ? ` · ${l.email}` : ""}
                      </div>
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>

      <Dialog open={creating !== null} onOpenChange={(o) => !o && setCreating(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create a lead</DialogTitle>
            <DialogDescription>Email: {creating?.fromEmail}. The email is linked to the new lead as a reply.</DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (creating) start(async () => done(await createLeadFromInbound(creating.id, { workspaceId: ws, businessName, contactPerson })));
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="cl-ws">Workspace</Label>
              <Select value={ws} onValueChange={setWs}>
                <SelectTrigger id="cl-ws" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {workspaces.map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      @{w.handle}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cl-name">Business name</Label>
              <Input id="cl-name" value={businessName} onChange={(e) => setBusinessName(e.target.value)} required />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cl-contact">Contact person</Label>
              <Input id="cl-contact" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreating(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending || !businessName.trim()}>
                {pending && <Loader2 className="size-4 animate-spin" />} Create & link
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
