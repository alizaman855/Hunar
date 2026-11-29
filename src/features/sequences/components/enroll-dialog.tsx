"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Repeat } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { enrollLead } from "@/features/sequences/actions";

type Props = {
  ws: string;
  leadId: string;
  sequences: { id: string; name: string; _count: { steps: number } }[];
  activeSequenceName: string | null;
};

export function EnrollDialog({ ws, leadId, sequences, activeSequenceName }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sequenceId, setSequenceId] = useState(sequences[0]?.id ?? "");
  const [pending, start] = useTransition();

  const enroll = () =>
    start(async () => {
      const res = await enrollLead(ws, leadId, sequenceId);
      if (!res.ok) return void toast.error(res.error);
      toast.success(res.data.message);
      setOpen(false);
      router.refresh();
    });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" disabled={!sequences.length}>
          <Repeat className="size-4" /> {activeSequenceName ? "In sequence" : "Enroll in sequence"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Enroll in a sequence</DialogTitle>
          <DialogDescription>
            {activeSequenceName
              ? `Already active in “${activeSequenceName}”. Stop it (Sequences tab) before enrolling in another.`
              : "Step 1 goes out on the next worker run, inside the lead's sending window. Each later step waits its gap after the previous email is actually sent. A reply stops the sequence."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="enroll-seq">Sequence</Label>
          <Select value={sequenceId} onValueChange={setSequenceId}>
            <SelectTrigger id="enroll-seq" className="w-full">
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
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={enroll} disabled={pending || !sequenceId || Boolean(activeSequenceName)}>
            {pending && <Loader2 className="size-4 animate-spin" />} Enroll
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
