"use client";

import { useState, useTransition } from "react";
import { stars } from "../format";
import { Loader2, MessageCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { whatsappLink } from "@/features/leads/normalize";
import { deleteSupplierProduct, saveSupplier, saveSupplierProduct } from "@/features/suppliers/actions";

/** "" → null, otherwise a number (NaN stays NaN so validation rejects it). */
export const numOrNull = (v: string) => (v.trim() === "" ? null : Number(v));

export function Field({ label, id, children, error }: { label: string; id: string; children: React.ReactNode; error?: string }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function WhatsAppLink({ phone, text = "Hi" }: { phone: string | null; text?: string }) {
  const href = whatsappLink(phone, text);
  if (!href) return null;
  return (
    <Button asChild size="xs" variant="outline">
      <a href={href} target="_blank" rel="noreferrer">
        <MessageCircle aria-hidden /> WhatsApp
      </a>
    </Button>
  );
}

type Supplier = { id: string; name: string; contactPerson: string | null; phone: string | null; location: string | null; qualityRating: number | null; notes: string | null };

type TriggerVariant = "default" | "outline";

export function SupplierDialog({ ws, supplier, variant }: { ws: string; supplier: Supplier | null; variant?: TriggerVariant }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({
    name: supplier?.name ?? "",
    contactPerson: supplier?.contactPerson ?? "",
    phone: supplier?.phone ?? "",
    location: supplier?.location ?? "",
    qualityRating: supplier?.qualityRating ? String(supplier.qualityRating) : "",
    notes: supplier?.notes ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, start] = useTransition();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  const save = () =>
    start(async () => {
      const res = await saveSupplier(ws, supplier?.id ?? null, { ...f, qualityRating: f.qualityRating ? Number(f.qualityRating) : null });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        return void toast.error(res.error);
      }
      toast.success("Supplier saved");
      setOpen(false);
    });

  return (
    <>
      <Button size="sm" variant={variant ?? (supplier ? "outline" : "default")} onClick={() => setOpen(true)}>
        {supplier ? <Pencil aria-hidden className="size-4" /> : <Plus aria-hidden className="size-4" />} {supplier ? "Edit" : "New supplier"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{supplier ? "Edit supplier" : "New supplier"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" id="s-name" error={errors.name?.[0]}>
              <Input id="s-name" value={f.name} onChange={set("name")} />
            </Field>
            <Field label="Contact person" id="s-contact">
              <Input id="s-contact" value={f.contactPerson} onChange={set("contactPerson")} />
            </Field>
            <Field label="Phone / WhatsApp" id="s-phone" error={errors.phone?.[0]}>
              <Input id="s-phone" value={f.phone} onChange={set("phone")} placeholder="+92 300 1234567" />
            </Field>
            <Field label="Location" id="s-location">
              <Input id="s-location" value={f.location} onChange={set("location")} placeholder="Sialkot" />
            </Field>
            <Field label="Quality rating" id="s-rating">
              <Select value={f.qualityRating || "none"} onValueChange={(v) => setF({ ...f, qualityRating: v === "none" ? "" : v })}>
                <SelectTrigger id="s-rating" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not rated</SelectItem>
                  {[5, 4, 3, 2, 1].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {stars(n)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="sm:col-span-2">
              <Field label="Notes" id="s-notes">
                <Textarea id="s-notes" rows={3} value={f.notes} onChange={set("notes")} />
              </Field>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={pending || !f.name.trim()}>
              {pending && <Loader2 aria-hidden className="size-4 animate-spin" />} Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

type Product = {
  id: string;
  name: string;
  category: string | null;
  moq: number | null;
  price50Pkr: number | null;
  price100Pkr: number | null;
  price300Pkr: number | null;
  sampleCostPkr: number | null;
  leadTimeDays: number | null;
};

const str = (n: number | null) => (n === null ? "" : String(n));

export function ProductDialog({ ws, supplierId, product, variant }: { ws: string; supplierId: string; product: Product | null; variant?: TriggerVariant }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({
    name: product?.name ?? "",
    category: product?.category ?? "",
    moq: str(product?.moq ?? null),
    price50Pkr: str(product?.price50Pkr ?? null),
    price100Pkr: str(product?.price100Pkr ?? null),
    price300Pkr: str(product?.price300Pkr ?? null),
    sampleCostPkr: str(product?.sampleCostPkr ?? null),
    leadTimeDays: str(product?.leadTimeDays ?? null),
  });
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, start] = useTransition();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const save = () =>
    start(async () => {
      const res = await saveSupplierProduct(ws, supplierId, product?.id ?? null, {
        name: f.name,
        category: f.category,
        moq: numOrNull(f.moq),
        price50Pkr: numOrNull(f.price50Pkr),
        price100Pkr: numOrNull(f.price100Pkr),
        price300Pkr: numOrNull(f.price300Pkr),
        sampleCostPkr: numOrNull(f.sampleCostPkr),
        leadTimeDays: numOrNull(f.leadTimeDays),
      });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        return void toast.error(res.error);
      }
      toast.success("Product saved");
      setOpen(false);
      if (!product) setF({ name: "", category: "", moq: "", price50Pkr: "", price100Pkr: "", price300Pkr: "", sampleCostPkr: "", leadTimeDays: "" });
    });

  const num = (k: keyof typeof f, label: string) => (
    <Field label={label} id={`p-${k}`} error={errors[k]?.[0]}>
      <Input id={`p-${k}`} inputMode="decimal" value={f[k]} onChange={set(k)} />
    </Field>
  );

  return (
    <>
      {product ? (
        <Button size="icon-sm" variant="ghost" aria-label={`Edit ${product.name}`} onClick={() => setOpen(true)}>
          <Pencil aria-hidden className="size-4" />
        </Button>
      ) : (
        <Button size="sm" variant={variant ?? "default"} onClick={() => setOpen(true)}>
          <Plus aria-hidden className="size-4" /> Add product
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{product ? "Edit product" : "Add product"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" id="p-name" error={errors.name?.[0]}>
              <Input id="p-name" value={f.name} onChange={set("name")} placeholder="16oz PU boxing glove" />
            </Field>
            <Field label="Category" id="p-category">
              <Input id="p-category" value={f.category} onChange={set("category")} />
            </Field>
            {num("moq", "MOQ (pcs)")}
            {num("leadTimeDays", "Lead time (days)")}
            {num("price50Pkr", "Price @ 50 pcs (PKR)")}
            {num("price100Pkr", "Price @ 100 pcs (PKR)")}
            {num("price300Pkr", "Price @ 300 pcs (PKR)")}
            {num("sampleCostPkr", "Sample cost (PKR)")}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={pending || !f.name.trim()}>
              {pending && <Loader2 aria-hidden className="size-4 animate-spin" />} Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function DeleteProductButton({ ws, supplierId, product }: { ws: string; supplierId: string; product: { id: string; name: string } }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="icon-sm"
      variant="ghost"
      className="[&_svg]:text-destructive"
      aria-label={`Delete ${product.name}`}
      disabled={pending}
      onClick={() =>
        start(async () => {
          if (!window.confirm(`Delete “${product.name}”? Existing orders keep their copy.`)) return;
          const res = await deleteSupplierProduct(ws, supplierId, product.id);
          if (!res.ok) toast.error(res.error);
        })
      }
    >
      <Trash2 aria-hidden className="size-4" />
    </Button>
  );
}
