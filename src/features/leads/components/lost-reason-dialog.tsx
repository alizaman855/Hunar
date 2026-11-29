"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const QUICK_REASONS = ["Price too high", "No response", "Went with another supplier", "MOQ too high", "Not a fit"];

type Props = {
  open: boolean;
  businessName: string;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
};

export function LostReasonDialog({ open, businessName, onCancel, onConfirm }: Props) {
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (open) setReason("");
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mark {businessName} as lost</DialogTitle>
          <DialogDescription>Optional — a reason helps spot patterns later.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm(reason.trim());
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="lost-reason">Reason</Label>
            <Input id="lost-reason" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus maxLength={300} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_REASONS.map((r) => (
              <Button key={r} type="button" size="sm" variant="secondary" className="h-7 text-xs" onClick={() => setReason(r)}>
                {r}
              </Button>
            ))}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit">Mark as lost</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
