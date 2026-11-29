"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action";
import { Field } from "@/features/suppliers/components/supplier-forms";
import { changePassword, saveBusinessSettings, saveSendingSettings, saveWorkspaceSettings } from "@/features/settings/actions";

type Errors = Record<string, string[] | undefined>;

/** Shared submit plumbing: pending state, field errors, toast. */
function useSubmit() {
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Errors>({});
  const submit = (fn: () => Promise<ActionResult>, done = "Saved", after?: () => void) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        return void toast.error(res.error);
      }
      setErrors({});
      toast.success(done);
      after?.();
    });
  return { pending, errors, submit };
}

const num = (v: string) => (v.trim() === "" ? NaN : Number(v));

function Save({ pending, label = "Save" }: { pending: boolean; label?: string }) {
  return (
    <div className="flex justify-end sm:col-span-full">
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="size-4 animate-spin" />} {label}
      </Button>
    </div>
  );
}

export type SendingValues = {
  dailyEmailLimit: number;
  sendWindowStartHour: number;
  sendWindowEndHour: number;
  minGapMinutes: number;
  maxGapMinutes: number;
  warmupMode: boolean;
  warmupStartVolume: number;
  warmupWeeklyIncrement: number;
  dryRun: boolean;
};

export function SendingForm({ initial, effectiveLimit, warmupSince }: { initial: SendingValues; effectiveLimit: number; warmupSince: string | null }) {
  const [f, setF] = useState(() => Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, typeof v === "boolean" ? v : String(v)])) as Record<keyof SendingValues, string | boolean>);
  const { pending, errors, submit } = useSubmit();
  const text = (k: keyof SendingValues) => ({ value: f[k] as string, onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value }), inputMode: "numeric" as const });
  const values = (): SendingValues => ({
    dailyEmailLimit: num(f.dailyEmailLimit as string),
    sendWindowStartHour: num(f.sendWindowStartHour as string),
    sendWindowEndHour: num(f.sendWindowEndHour as string),
    minGapMinutes: num(f.minGapMinutes as string),
    maxGapMinutes: num(f.maxGapMinutes as string),
    warmupMode: f.warmupMode as boolean,
    warmupStartVolume: num(f.warmupStartVolume as string),
    warmupWeeklyIncrement: num(f.warmupWeeklyIncrement as string),
    dryRun: f.dryRun as boolean,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Email sending</CardTitle>
        <CardDescription>
          Today&apos;s limit: <span className="font-medium text-foreground tabular-nums">{effectiveLimit}</span> emails
          {initial.warmupMode && warmupSince ? ` (warm-up since ${warmupSince})` : ""}. One-off sends and sequences share it.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-3 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit(() => saveSendingSettings(values()));
          }}
        >
          <Field label="Daily email limit" id="st-limit" error={errors.dailyEmailLimit?.[0]}>
            <Input id="st-limit" {...text("dailyEmailLimit")} />
          </Field>
          <Field label="Send from (hour, lead's time)" id="st-start" error={errors.sendWindowStartHour?.[0]}>
            <Input id="st-start" {...text("sendWindowStartHour")} />
          </Field>
          <Field label="Send until (hour)" id="st-end" error={errors.sendWindowEndHour?.[0]}>
            <Input id="st-end" {...text("sendWindowEndHour")} />
          </Field>
          <Field label="Min gap between emails (min)" id="st-min" error={errors.minGapMinutes?.[0]}>
            <Input id="st-min" {...text("minGapMinutes")} />
          </Field>
          <Field label="Max gap between emails (min)" id="st-max" error={errors.maxGapMinutes?.[0]}>
            <Input id="st-max" {...text("maxGapMinutes")} />
          </Field>
          <div />
          <label className="flex items-start gap-2 text-sm sm:col-span-3">
            <Checkbox checked={f.warmupMode as boolean} onCheckedChange={(v) => setF({ ...f, warmupMode: Boolean(v) })} className="mt-0.5" />
            <span>
              <span className="font-medium">Warm-up</span>
              <span className="block text-xs text-muted-foreground">For a new mailbox: start low and raise the limit every week, up to the daily limit.</span>
            </span>
          </label>
          {f.warmupMode && (
            <>
              <Field label="Start at (emails/day)" id="st-wstart" error={errors.warmupStartVolume?.[0]}>
                <Input id="st-wstart" {...text("warmupStartVolume")} />
              </Field>
              <Field label="Add each week" id="st-winc" error={errors.warmupWeeklyIncrement?.[0]}>
                <Input id="st-winc" {...text("warmupWeeklyIncrement")} />
              </Field>
              <div />
            </>
          )}
          <label className="flex items-start gap-2 text-sm sm:col-span-3">
            <Checkbox checked={f.dryRun as boolean} onCheckedChange={(v) => setF({ ...f, dryRun: Boolean(v) })} className="mt-0.5" />
            <span>
              <span className="font-medium">Dry run</span>
              <span className="block text-xs text-muted-foreground">
                Background jobs (sequences, send queue, inbox) only plan and report; nothing is sent or changed. Emails you send yourself with Undo still go out.
              </span>
            </span>
          </label>
          <Save pending={pending} />
        </form>
      </CardContent>
    </Card>
  );
}

export function BusinessForm({ initial }: { initial: { usdToPkrRate: number; businessWhatsapp: string; unsubscribeText: string } }) {
  const [f, setF] = useState({ ...initial, usdToPkrRate: String(initial.usdToPkrRate) });
  const { pending, errors, submit } = useSubmit();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Business</CardTitle>
        <CardDescription>Used for margins and new orders, quote PDFs and every outgoing email.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit(() => saveBusinessSettings({ ...f, usdToPkrRate: num(f.usdToPkrRate) }));
          }}
        >
          <Field label="1 USD = PKR" id="st-rate" error={errors.usdToPkrRate?.[0]}>
            <Input id="st-rate" inputMode="decimal" value={f.usdToPkrRate} onChange={(e) => setF({ ...f, usdToPkrRate: e.target.value })} />
          </Field>
          <Field label="Business WhatsApp (on quotes)" id="st-wa" error={errors.businessWhatsapp?.[0]}>
            <Input id="st-wa" value={f.businessWhatsapp} onChange={(e) => setF({ ...f, businessWhatsapp: e.target.value })} placeholder="+92 300 1234567" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Unsubscribe line (end of every email)" id="st-unsub" error={errors.unsubscribeText?.[0]}>
              <Input id="st-unsub" value={f.unsubscribeText} onChange={(e) => setF({ ...f, unsubscribeText: e.target.value })} />
            </Field>
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2">Existing orders keep the rate they were created with.</p>
          <Save pending={pending} />
        </form>
      </CardContent>
    </Card>
  );
}

export function WorkspaceForm({ workspace }: { workspace: { id: string; handle: string; fromName: string; defaultSignature: string; dmDailyLimit: number } }) {
  const [f, setF] = useState({ fromName: workspace.fromName, defaultSignature: workspace.defaultSignature, dmDailyLimit: String(workspace.dmDailyLimit) });
  const { pending, errors, submit } = useSubmit();
  return (
    <form
      className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_8rem]"
      onSubmit={(e) => {
        e.preventDefault();
        submit(() => saveWorkspaceSettings(workspace.id, { ...f, dmDailyLimit: num(f.dmDailyLimit) }), `@${workspace.handle} saved`);
      }}
    >
      <p className="font-medium sm:col-span-2">@{workspace.handle}</p>
      <Field label="From name" id={`ws-from-${workspace.id}`} error={errors.fromName?.[0]}>
        <Input id={`ws-from-${workspace.id}`} value={f.fromName} onChange={(e) => setF({ ...f, fromName: e.target.value })} />
      </Field>
      <Field label="DM limit / day" id={`ws-dm-${workspace.id}`} error={errors.dmDailyLimit?.[0]}>
        <Input id={`ws-dm-${workspace.id}`} inputMode="numeric" value={f.dmDailyLimit} onChange={(e) => setF({ ...f, dmDailyLimit: e.target.value })} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Signature ({{signature}})" id={`ws-sig-${workspace.id}`} error={errors.defaultSignature?.[0]}>
          <Textarea id={`ws-sig-${workspace.id}`} rows={3} value={f.defaultSignature} onChange={(e) => setF({ ...f, defaultSignature: e.target.value })} />
        </Field>
      </div>
      <Save pending={pending} />
    </form>
  );
}

export function PasswordForm() {
  const blank = { current: "", next: "", confirm: "" };
  const [f, setF] = useState(blank);
  const { pending, errors, submit } = useSubmit();
  const field = (k: keyof typeof blank, label: string, autoComplete: string) => (
    <Field label={label} id={`pw-${k}`} error={errors[k]?.[0]}>
      <Input id={`pw-${k}`} type="password" autoComplete={autoComplete} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </Field>
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Login password</CardTitle>
        <CardDescription>Still one password for the app. Changing it signs out every other browser. Forgot it? Run <code>npm run password:reset</code> to go back to ADMIN_PASSWORD from .env.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-3 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit(() => changePassword(f), "Password changed", () => setF(blank));
          }}
        >
          {field("current", "Current password", "current-password")}
          {field("next", "New password", "new-password")}
          {field("confirm", "Repeat new password", "new-password")}
          <Save pending={pending} label="Change password" />
        </form>
      </CardContent>
    </Card>
  );
}
