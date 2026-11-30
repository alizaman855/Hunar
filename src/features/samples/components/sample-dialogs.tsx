"use client";

import { useState, useTransition } from "react";
import { Loader2, Package, PackageCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field, numOrNull } from "@/features/suppliers/components/supplier-forms";
import { createSample, updateSampleDelivery } from "@/features/samples/actions";

type Props = { ws: string; leadId: string; productInterest: string | null; suppliers: { id: string; name: string }[]; today: string };

export function MarkSampleSentDialog({ ws, leadId, productInterest, suppliers, today }: Props) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ product: productInterest ?? "", supplierId: "", costPkr: "", courier: "", trackingNumber: "", sentAt: today });
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, start] = useTransition();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const save = () =>
    start(async () => {
      const res = await createSample(ws, leadId, { ...f, supplierId: f.supplierId || null, costPkr: numOrNull(f.costPkr) });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        return void toast.error(res.error);
      }
      toast.success("Sample recorded");
      setOpen(false);
    });

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Package aria-hidden className="size-4" /> Mark sample sent
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark sample sent</DialogTitle>
            <DialogDescription>Logs the sample on the timeline and moves the lead to Sample sent.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Product" id="sm-product" error={errors.product?.[0]}>
                <Input id="sm-product" value={f.product} onChange={set("product")} />
              </Field>
            </div>
            <Field label="Supplier" id="sm-supplier">
              <Select value={f.supplierId || "none"} onValueChange={(v) => setF({ ...f, supplierId: v === "none" ? "" : v })}>
                <SelectTrigger id="sm-supplier" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">—</SelectItem>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Cost (PKR)" id="sm-cost" error={errors.costPkr?.[0]}>
              <Input id="sm-cost" inputMode="decimal" value={f.costPkr} onChange={set("costPkr")} />
            </Field>
            <Field label="Courier" id="sm-courier">
              <Input id="sm-courier" value={f.courier} onChange={set("courier")} placeholder="DHL" />
            </Field>
            <Field label="Tracking number" id="sm-tracking">
              <Input id="sm-tracking" value={f.trackingNumber} onChange={set("trackingNumber")} />
            </Field>
            <Field label="Sent on" id="sm-sent" error={errors.sentAt?.[0]}>
              <Input id="sm-sent" type="date" value={f.sentAt} onChange={set("sentAt")} />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={pending || !f.product.trim()}>
              {pending && <Loader2 aria-hidden className="size-4 animate-spin" />} Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function SampleDeliveryDialog({ ws, sample, today }: { ws: string; sample: { id: string; product: string; deliveredAt: string; feedback: string | null }; today: string }) {
  const [open, setOpen] = useState(false);
  const [deliveredAt, setDeliveredAt] = useState(sample.deliveredAt || today);
  const [feedback, setFeedback] = useState(sample.feedback ?? "");
  const [pending, start] = useTransition();

  const save = (date: string) =>
    start(async () => {
      const res = await updateSampleDelivery(ws, sample.id, { deliveredAt: date, feedback });
      if (!res.ok) return void toast.error(res.error);
      toast.success(date ? "Sample marked delivered" : "Saved");
      setOpen(false);
    });

  return (
    <>
      <Button size="xs" variant="outline" onClick={() => setOpen(true)}>
        <PackageCheck aria-hidden /> {sample.deliveredAt ? "Feedback" : "Delivered"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{sample.product}</DialogTitle>
            <DialogDescription>Delivery date and what the customer thought of it.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <Field label="Delivered on" id="sd-date">
              <Input id="sd-date" type="date" value={deliveredAt} onChange={(e) => setDeliveredAt(e.target.value)} className="w-full sm:w-44" />
            </Field>
            <Field label="Feedback" id="sd-feedback">
              <Textarea id="sd-feedback" rows={4} value={feedback} onChange={(e) => setFeedback(e.target.value)} />
            </Field>
          </div>
          <DialogFooter className="sm:justify-between">
            {sample.deliveredAt ? (
              <Button variant="ghost" onClick={() => save("")} disabled={pending}>
                Mark in transit again
              </Button>
            ) : (
              <span />
            )}
            <Button onClick={() => save(deliveredAt)} disabled={pending || !deliveredAt}>
              {pending && <Loader2 aria-hidden className="size-4 animate-spin" />} Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
