"use client";

import { useEffect, useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { approveFirstLines, generateFirstLines, type BulkLine } from "@/features/ai/actions";

export const BULK_FIRST_LINES_MAX = 25;

type Row = BulkLine & { draft: string; approved: boolean };

/** Generates suggestions for the selected leads; each can be edited and approved. */
export function BulkFirstLinesDialog({ ws, ids, onClose, onDone }: { ws: string; ids: string[]; onClose: () => void; onDone: () => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSave] = useTransition();

  useEffect(() => {
    let cancelled = false;
    generateFirstLines(ws, ids.slice(0, BULK_FIRST_LINES_MAX)).then((res) => {
      if (cancelled) return;
      if (!res.ok) return setError(res.error);
      // Leads that already have a line start unticked, so nothing is replaced by accident.
      setRows(res.data.map((r) => ({ ...r, draft: r.text ?? "", approved: Boolean(r.text) && !r.current })));
    });
    return () => {
      cancelled = true;
    };
  }, [ws, ids]);

  const update = (leadId: string, patch: Partial<Row>) => setRows((rs) => rs?.map((r) => (r.leadId === leadId ? { ...r, ...patch } : r)) ?? null);
  const chosen = rows?.filter((r) => r.approved && r.draft.trim()) ?? [];

  const save = () =>
    startSave(async () => {
      const res = await approveFirstLines(ws, chosen.map((r) => ({ leadId: r.leadId, text: r.draft })));
      if (!res.ok) return void toast.error(res.error);
      toast.success(`Saved ${res.data.saved} first line${res.data.saved === 1 ? "" : "s"}`);
      onDone();
    });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Generate first lines</DialogTitle>
          <DialogDescription>
            Review each suggestion, edit it if needed, and tick the ones to save as the lead&apos;s personal first line.
            {ids.length > BULK_FIRST_LINES_MAX && ` Only the first ${BULK_FIRST_LINES_MAX} selected leads are included.`}
          </DialogDescription>
        </DialogHeader>

        {error && <p className="text-sm text-destructive">{error}</p>}
        {!rows && !error && (
          <p className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin text-muted-foreground" /> Writing {Math.min(ids.length, BULK_FIRST_LINES_MAX)} first lines…
          </p>
        )}
        {rows && (
          <ul className="grid gap-3">
            {rows.map((r) => (
              <li key={r.leadId} className="grid gap-2 rounded-lg border border-border bg-surface p-3">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <Checkbox checked={r.approved} disabled={!r.text} onCheckedChange={(v) => update(r.leadId, { approved: Boolean(v) })} />
                  {r.businessName}
                </label>
                {r.error ? (
                  <p className="text-xs text-destructive">{r.error}</p>
                ) : (
                  <Textarea rows={2} value={r.draft} onChange={(e) => update(r.leadId, { draft: e.target.value })} aria-label={`First line for ${r.businessName}`} />
                )}
                {r.current && <p className="text-xs text-muted-foreground">Current: {r.current}</p>}
              </li>
            ))}
          </ul>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || chosen.length === 0}>
            {saving && <Loader2 className="size-4 animate-spin" />} Approve {chosen.length || ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
