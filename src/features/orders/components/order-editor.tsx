"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { OrderStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatUsd } from "@/lib/format";
import { outstanding } from "@/features/sales/money";
import { ORDER_STATUS_LABEL, ORDER_STATUSES } from "@/features/sales/schemas";
import { Field } from "@/features/suppliers/components/supplier-forms";
import { updateOrder } from "@/features/orders/actions";
import { cn } from "@/lib/utils";

export type OrderEditable = {
  id: string;
  status: OrderStatus;
  courier: string;
  trackingNumber: string;
  dueDate: string;
  advancePaidUsd: number;
  advancePaidAt: string;
  balancePaidUsd: number;
  balancePaidAt: string;
  notes: string;
  totalUsd: number;
};

/** Status, shipping, payments. No delete: set Cancelled instead. */
export function OrderEditor({ ws, order, today }: { ws: string; order: OrderEditable; today: string }) {
  const [f, setF] = useState({ ...order, advancePaidUsd: String(order.advancePaidUsd || ""), balancePaidUsd: String(order.balancePaidUsd || "") });
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, start] = useTransition();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const advance = Number(f.advancePaidUsd) || 0;
  const balance = Number(f.balancePaidUsd) || 0;
  const due = outstanding({ totalUsd: order.totalUsd, advancePaidUsd: advance, balancePaidUsd: balance });

  const save = () =>
    start(async () => {
      const res = await updateOrder(ws, order.id, {
        status: f.status,
        courier: f.courier,
        trackingNumber: f.trackingNumber,
        dueDate: f.dueDate,
        advancePaidUsd: advance,
        advancePaidAt: advance > 0 ? f.advancePaidAt || today : "",
        balancePaidUsd: balance,
        balancePaidAt: balance > 0 ? f.balancePaidAt || today : "",
        notes: f.notes,
      });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        return void toast.error(res.error);
      }
      setErrors({});
      toast.success("Order saved");
    });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Status & shipping</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Field label="Status" id="o-status">
            <Select value={f.status} onValueChange={(v) => setF({ ...f, status: v as OrderStatus })}>
              <SelectTrigger id="o-status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ORDER_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {ORDER_STATUS_LABEL[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Due date" id="o-due">
            <Input id="o-due" type="date" value={f.dueDate} onChange={set("dueDate")} />
          </Field>
          <Field label="Courier" id="o-courier">
            <Input id="o-courier" value={f.courier} onChange={set("courier")} placeholder="DHL" />
          </Field>
          <Field label="Tracking number" id="o-tracking">
            <Input id="o-tracking" value={f.trackingNumber} onChange={set("trackingNumber")} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Notes" id="o-notes">
              <Textarea id="o-notes" rows={3} value={f.notes} onChange={set("notes")} />
            </Field>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Payments</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Field label="Advance paid (USD)" id="o-adv" error={errors.advancePaidUsd?.[0]}>
            <Input id="o-adv" inputMode="decimal" className="tabular-nums" value={f.advancePaidUsd} onChange={set("advancePaidUsd")} placeholder={(order.totalUsd / 2).toFixed(2)} />
          </Field>
          <Field label="Advance date" id="o-adv-date">
            <Input id="o-adv-date" type="date" value={f.advancePaidAt} onChange={set("advancePaidAt")} />
          </Field>
          <Field label="Balance paid (USD)" id="o-bal" error={errors.balancePaidUsd?.[0]}>
            <Input id="o-bal" inputMode="decimal" className="tabular-nums" value={f.balancePaidUsd} onChange={set("balancePaidUsd")} />
          </Field>
          <Field label="Balance date" id="o-bal-date">
            <Input id="o-bal-date" type="date" value={f.balancePaidAt} onChange={set("balancePaidAt")} />
          </Field>
          <dl className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-2 rounded-md border border-border p-3 text-sm sm:col-span-2">
            <dt className="type-label">Total</dt>
            <dd className="text-right tabular-nums">{formatUsd(order.totalUsd)}</dd>
            <dt className="type-label">Paid</dt>
            <dd className="text-right tabular-nums">{formatUsd(advance + balance)}</dd>
            <dt className="type-label border-t border-border pt-2 text-foreground">Outstanding</dt>
            <dd className={cn("border-t border-border pt-2 text-right text-[15px] font-medium tabular-nums", due > 0 ? "text-gold" : due < 0 ? "text-destructive" : "text-muted-foreground")}>
              {formatUsd(due)}
            </dd>
          </dl>
        </CardContent>
      </Card>
      <div className="flex justify-end lg:col-span-2">
        <Button onClick={save} disabled={pending}>
          {pending && <Loader2 aria-hidden className="size-4 animate-spin" />} Save order
        </Button>
      </div>
    </div>
  );
}
