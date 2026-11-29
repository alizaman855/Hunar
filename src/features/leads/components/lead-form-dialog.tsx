"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import type { LeadSource, LeadStatus, LeadType } from "@prisma/client";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createLead } from "@/features/leads/actions";
import {
  LEAD_SOURCE_LABEL,
  LEAD_SOURCES,
  LEAD_STATUS_LABEL,
  LEAD_STATUSES,
  LEAD_TYPE_LABEL,
  LEAD_TYPES,
} from "@/features/leads/constants";
import type { DuplicateMatch } from "@/features/leads/dedupe";
import type { LeadCreateInput } from "@/features/leads/schemas";
import { CountrySelect } from "@/features/leads/components/country-select";
import { DuplicateList } from "@/features/leads/components/duplicate-list";
import { EnumSelect } from "@/features/leads/components/enum-select";

type FormState = {
  businessName: string;
  contactPerson: string;
  type: LeadType;
  status: LeadStatus;
  source: LeadSource;
  country: string | null;
  instagram: string;
  email: string;
  website: string;
  phone: string;
  productInterest: string;
  followers: string;
  notes: string;
};

const EMPTY: FormState = {
  businessName: "",
  contactPerson: "",
  type: "OTHER",
  status: "NOT_CONTACTED",
  source: "INSTAGRAM",
  country: null,
  instagram: "",
  email: "",
  website: "",
  phone: "",
  productInterest: "",
  followers: "",
  notes: "",
};

export function LeadFormDialog({ ws }: { ws: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [duplicates, setDuplicates] = useState<DuplicateMatch[] | null>(null);
  const [pending, startTransition] = useTransition();

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (duplicates) setDuplicates(null);
  };

  function submit(force: boolean) {
    const followers = form.followers.trim() ? Number(form.followers.replace(/[, ]/g, "")) : null;
    const input: LeadCreateInput = {
      ...form,
      followers: followers !== null && Number.isFinite(followers) ? Math.round(followers) : null,
    };
    startTransition(async () => {
      const res = await createLead(ws, input, { force });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
        return;
      }
      if ("duplicates" in res.data) {
        setDuplicates(res.data.duplicates);
        return;
      }
      toast.success(`${form.businessName} added`);
      setOpen(false);
      setForm(EMPTY);
      setErrors({});
      setDuplicates(null);
      router.push(`/${ws}/leads/${res.data.id}`);
    });
  }

  const err = (k: string) => errors[k]?.[0];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="size-4" /> New lead
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>New lead</DialogTitle>
          <DialogDescription>Email, Instagram and website are checked for duplicates across all workspaces.</DialogDescription>
        </DialogHeader>

        <form
          id="lead-form"
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit(false);
          }}
        >
          <Field label="Business name *" htmlFor="businessName" error={err("businessName")} className="sm:col-span-2">
            <Input id="businessName" required value={form.businessName} onChange={(e) => set("businessName", e.target.value)} autoFocus />
          </Field>
          <Field label="Contact person" htmlFor="contactPerson" error={err("contactPerson")}>
            <Input id="contactPerson" value={form.contactPerson} onChange={(e) => set("contactPerson", e.target.value)} />
          </Field>
          <Field label="Country" htmlFor="country" error={err("country")}>
            <CountrySelect id="country" value={form.country} onChange={(v) => set("country", v)} />
          </Field>
          <Field label="Type" htmlFor="type">
            <EnumSelect id="type" value={form.type} onChange={(v) => set("type", v)} options={LEAD_TYPES} labels={LEAD_TYPE_LABEL} />
          </Field>
          <Field label="Source" htmlFor="source">
            <EnumSelect id="source" value={form.source} onChange={(v) => set("source", v)} options={LEAD_SOURCES} labels={LEAD_SOURCE_LABEL} />
          </Field>
          <Field label="Instagram" htmlFor="instagram" error={err("instagram")}>
            <Input id="instagram" placeholder="@handle or profile URL" value={form.instagram} onChange={(e) => set("instagram", e.target.value)} />
          </Field>
          <Field label="Email" htmlFor="email" error={err("email")}>
            <Input id="email" type="email" inputMode="email" value={form.email} onChange={(e) => set("email", e.target.value)} />
          </Field>
          <Field label="Website" htmlFor="website" error={err("website")}>
            <Input id="website" inputMode="url" placeholder="brand.com" value={form.website} onChange={(e) => set("website", e.target.value)} />
          </Field>
          <Field label="Phone / WhatsApp" htmlFor="phone" error={err("phone")}>
            <Input id="phone" type="tel" placeholder="+44 7911 123456" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
          </Field>
          <Field label="Product interest" htmlFor="productInterest">
            <Input id="productInterest" placeholder="Boxing gloves" value={form.productInterest} onChange={(e) => set("productInterest", e.target.value)} />
          </Field>
          <Field label="Followers" htmlFor="followers" error={err("followers")}>
            <Input id="followers" inputMode="numeric" value={form.followers} onChange={(e) => set("followers", e.target.value)} />
          </Field>
          <Field label="Status" htmlFor="status">
            <EnumSelect id="status" value={form.status} onChange={(v) => set("status", v)} options={LEAD_STATUSES} labels={LEAD_STATUS_LABEL} />
          </Field>
          <Field label="Notes" htmlFor="notes" className="sm:col-span-2">
            <Textarea id="notes" rows={3} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
          </Field>
        </form>

        {duplicates && (
          <Alert>
            <AlertTitle>Possible duplicate{duplicates.length > 1 ? "s" : ""}</AlertTitle>
            <AlertDescription className="mt-2 flex flex-col gap-2">
              <DuplicateList matches={duplicates} />
            </AlertDescription>
          </Alert>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          {duplicates ? (
            <Button onClick={() => submit(true)} disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" />} Create anyway
            </Button>
          ) : (
            <Button type="submit" form="lead-form" disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" />} Create lead
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  htmlFor,
  error,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`grid gap-1.5 ${className ?? ""}`}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
