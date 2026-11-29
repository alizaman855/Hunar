"use client";

import { useState, useTransition } from "react";
import { Download, Loader2, Repeat, Sparkles, Tag, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { LeadStatus } from "@prisma/client";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { downloadText } from "@/lib/download";
import {
  bulkAddTag,
  bulkChangeStatus,
  bulkDeleteLeads,
  bulkEnroll,
  exportLeadsCsv,
} from "@/features/leads/actions";
import { LEAD_STATUS_LABEL, LEAD_STATUSES } from "@/features/leads/constants";
import type { SequenceOption } from "@/features/leads/queries";
import { StatusBadge } from "@/features/leads/components/status-badge";
import { BulkFirstLinesDialog } from "@/features/ai/components/bulk-first-lines-dialog";

type Props = {
  ws: string;
  ids: string[];
  sequences: SequenceOption[];
  aiEnabled: boolean;
  onDone: () => void;
};

export function BulkActionsBar({ ws, ids, sequences, aiEnabled, onDone }: Props) {
  const [pending, startTransition] = useTransition();
  const [tag, setTag] = useState("");
  const [tagOpen, setTagOpen] = useState(false);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [sequenceId, setSequenceId] = useState<string>(sequences[0]?.id ?? "");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [firstLineIds, setFirstLineIds] = useState<string[] | null>(null);
  const n = ids.length;

  const run = (fn: () => Promise<void>) => startTransition(fn);

  const changeStatus = (status: LeadStatus) =>
    run(async () => {
      const res = await bulkChangeStatus(ws, ids, status);
      if (!res.ok) return void toast.error(res.error);
      toast.success(`${res.data.changed} lead${res.data.changed === 1 ? "" : "s"} moved to ${LEAD_STATUS_LABEL[status]}`);
      onDone();
    });

  const addTag = () =>
    run(async () => {
      const res = await bulkAddTag(ws, ids, tag);
      if (!res.ok) return void toast.error(res.error);
      toast.success(`Tagged ${res.data.updated} lead${res.data.updated === 1 ? "" : "s"} “${tag.trim().toLowerCase()}”`);
      setTag("");
      setTagOpen(false);
      onDone();
    });

  const enroll = () =>
    run(async () => {
      const res = await bulkEnroll(ws, ids, sequenceId);
      if (!res.ok) return void toast.error(res.error);
      const { enrolled, skipped } = res.data;
      const reasons = [
        skipped.alreadyActive && `${skipped.alreadyActive} already in a sequence`,
        skipped.noEmail && `${skipped.noEmail} without email`,
        skipped.doNotContact && `${skipped.doNotContact} do-not-contact`,
        skipped.suppressed && `${skipped.suppressed} suppressed`,
      ].filter(Boolean);
      toast.success(`Enrolled ${enrolled} lead${enrolled === 1 ? "" : "s"}`, {
        description: reasons.length ? `Skipped: ${reasons.join(", ")}` : undefined,
      });
      setEnrollOpen(false);
      onDone();
    });

  const exportCsv = () =>
    run(async () => {
      const res = await exportLeadsCsv(ws, ids);
      if (!res.ok) return void toast.error(res.error);
      downloadText(res.data.csv, res.data.fileName);
    });

  const remove = () =>
    run(async () => {
      const res = await bulkDeleteLeads(ws, ids);
      if (!res.ok) return void toast.error(res.error);
      toast.success(`Deleted ${res.data.deleted} lead${res.data.deleted === 1 ? "" : "s"}`, {
        description: res.data.keptWithOrders ? `${res.data.keptWithOrders} kept because they have orders` : undefined,
      });
      setDeleteOpen(false);
      onDone();
    });

  return (
    <div
      role="toolbar"
      aria-label="Bulk actions"
      className="sticky bottom-3 z-20 mx-auto flex w-fit max-w-full flex-wrap items-center gap-1 rounded-lg border bg-popover p-1.5 shadow-lg"
    >
      <span className="px-2 text-sm font-medium tabular-nums">{n} selected</span>
      {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" />}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="ghost" disabled={pending}>
            Status
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuLabel>Move to</DropdownMenuLabel>
          {LEAD_STATUSES.map((s) => (
            <DropdownMenuItem key={s} onSelect={() => changeStatus(s)}>
              <StatusBadge status={s} />
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <Popover open={tagOpen} onOpenChange={setTagOpen}>
        <PopoverTrigger asChild>
          <Button size="sm" variant="ghost" disabled={pending}>
            <Tag className="size-4" /> Tag
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-64">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              addTag();
            }}
          >
            <Input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="e.g. vip" autoFocus aria-label="Tag" />
            <Button type="submit" size="sm" disabled={!tag.trim() || pending}>
              Add
            </Button>
          </form>
        </PopoverContent>
      </Popover>

      <Button size="sm" variant="ghost" disabled={pending || !sequences.length} onClick={() => setEnrollOpen(true)}>
        <Repeat className="size-4" /> Enroll
      </Button>
      {aiEnabled && (
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => setFirstLineIds(ids)}>
          <Sparkles className="size-4" /> First lines
        </Button>
      )}
      <Button size="sm" variant="ghost" disabled={pending} onClick={exportCsv}>
        <Download className="size-4" /> Export
      </Button>
      <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={() => setDeleteOpen(true)}>
        <Trash2 className="size-4" /> Delete
      </Button>
      <Button size="icon" variant="ghost" className="size-8" aria-label="Clear selection" onClick={onDone}>
        <X className="size-4" />
      </Button>

      <Dialog open={enrollOpen} onOpenChange={setEnrollOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enroll {n} lead{n === 1 ? "" : "s"} in a sequence</DialogTitle>
            <DialogDescription>
              Leads that are do-not-contact, suppressed, already in a sequence, or have no email (for email steps) are skipped.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="sequence">Sequence</Label>
            <Select value={sequenceId} onValueChange={setSequenceId}>
              <SelectTrigger id="sequence" className="w-full">
                <SelectValue placeholder="Choose a sequence" />
              </SelectTrigger>
              <SelectContent>
                {sequences.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name} · {s._count.steps} steps
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEnrollOpen(false)}>
              Cancel
            </Button>
            <Button onClick={enroll} disabled={!sequenceId || pending}>
              {pending && <Loader2 className="size-4 animate-spin" />} Enroll
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {firstLineIds && (
        <BulkFirstLinesDialog
          ws={ws}
          ids={firstLineIds}
          onClose={() => setFirstLineIds(null)}
          onDone={() => {
            setFirstLineIds(null);
            onDone();
          }}
        />
      )}

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {n} lead{n === 1 ? "" : "s"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Their activities, emails, quotes and samples are deleted too. Leads with orders are kept. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                remove();
              }}
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={pending}
            >
              {pending && <Loader2 className="size-4 animate-spin" />} Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
