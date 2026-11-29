"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Check, Loader2, Pencil, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CountrySelect } from "@/features/leads/components/country-select";
import { EnumSelect } from "@/features/leads/components/enum-select";
import { cn } from "@/lib/utils";

type Base = {
  label: string;
  /** Rendered when not editing. Falls back to the raw value or an em dash. */
  display?: React.ReactNode;
  onSave: (value: unknown) => Promise<boolean>;
  className?: string;
};

export type EditableFieldProps = Base &
  (
    | { kind: "text" | "email" | "url" | "tel" | "textarea"; value: string | null; placeholder?: string }
    | { kind: "number"; value: number | null; step?: number; placeholder?: string }
    | { kind: "date"; value: string } // yyyy-mm-dd or ""
    | { kind: "enum"; value: string | null; options: readonly string[]; labels: Record<string, string>; nullable?: boolean }
    | { kind: "country"; value: string | null }
    | { kind: "tags"; value: string[] }
    | { kind: "boolean"; value: boolean; description?: string }
  );

/**
 * A label/value row that turns into an editor on click. Saves on Enter or blur
 * (Ctrl/⌘+Enter for multi-line), cancels on Escape. Selects save on change.
 */
export function EditableField(props: EditableFieldProps) {
  const { label, display, onSave, className } = props;
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();

  const save = (value: unknown) =>
    startTransition(async () => {
      if (await onSave(value)) setEditing(false);
    });

  // Selects, country, checkbox: immediate save, no edit mode.
  if (props.kind === "boolean") {
    return (
      <Row label={label} className={className}>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={props.value} disabled={pending} onCheckedChange={(v) => save(Boolean(v))} />
          {props.description}
          {pending && <Loader2 className="size-3.5 animate-spin" />}
        </label>
      </Row>
    );
  }
  if (props.kind === "enum") {
    return (
      <Row label={label} className={className}>
        <div className="flex items-center gap-2">
          <EnumSelect
            value={props.value}
            onChange={(v) => save(v)}
            options={props.options}
            labels={props.labels}
            placeholder="—"
            disabled={pending}
            className="h-8 w-full max-w-56"
          />
          {props.nullable && props.value && (
            <Button variant="ghost" size="icon" className="size-7" aria-label={`Clear ${label}`} onClick={() => save(null)}>
              <X className="size-3.5" />
            </Button>
          )}
          {pending && <Loader2 className="size-3.5 animate-spin" />}
        </div>
      </Row>
    );
  }
  if (props.kind === "country") {
    return (
      <Row label={label} className={className}>
        <div className="flex items-center gap-2">
          <CountrySelect value={props.value} onChange={(v) => save(v)} className="h-8 max-w-56" />
          {pending && <Loader2 className="size-3.5 animate-spin" />}
        </div>
      </Row>
    );
  }

  return (
    <Row label={label} className={className}>
      {editing ? (
        <Editor {...props} pending={pending} onCancel={() => setEditing(false)} onCommit={save} />
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="group flex w-full min-w-0 items-start gap-2 rounded px-1 py-0.5 text-left text-sm hover:bg-muted/70 focus-visible:bg-muted/70 focus-visible:outline-none"
          aria-label={`Edit ${label}`}
        >
          <span className="min-w-0 flex-1 break-words">{display ?? fallbackDisplay(props)}</span>
          <Pencil className="mt-0.5 size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-50 group-focus-visible:opacity-50" />
        </button>
      )}
    </Row>
  );
}

function fallbackDisplay(props: EditableFieldProps): React.ReactNode {
  const empty = <span className="text-muted-foreground">—</span>;
  switch (props.kind) {
    case "tags":
      return props.value.length ? (
        <span className="flex flex-wrap gap-1">
          {props.value.map((t) => (
            <Badge key={t} variant="secondary" className="font-normal">
              {t}
            </Badge>
          ))}
        </span>
      ) : (
        empty
      );
    case "number":
      return props.value ?? empty;
    default:
      return (props.value as string | null) || empty;
  }
}

function Editor(
  props: EditableFieldProps & { pending: boolean; onCancel: () => void; onCommit: (value: unknown) => void },
) {
  const initial =
    props.kind === "tags" ? props.value.join(", ") : props.kind === "number" ? (props.value?.toString() ?? "") : ((props.value as string | null) ?? "");
  const [draft, setDraft] = useState(initial);
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select?.();
  }, []);

  const commit = () => {
    if (draft === initial) return props.onCancel();
    if (props.kind === "number") {
      const n = draft.trim() === "" ? null : Number(draft.replace(/[, $]/g, ""));
      if (n !== null && !Number.isFinite(n)) return;
      return props.onCommit(n);
    }
    if (props.kind === "tags") {
      return props.onCommit([...new Set(draft.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))]);
    }
    props.onCommit(draft.trim() === "" ? null : draft);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      props.onCancel();
    }
    if (e.key === "Enter" && (props.kind !== "textarea" || e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      commit();
    }
  };

  const common = {
    ref,
    value: draft,
    disabled: props.pending,
    onChange: (e: React.ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) => setDraft(e.target.value),
    onKeyDown,
    "aria-label": props.label,
  };

  return (
    <div className="flex w-full items-start gap-1">
      {props.kind === "textarea" ? (
        <Textarea {...common} rows={5} className="text-sm" />
      ) : (
        <Input
          {...common}
          className="h-8 text-sm"
          type={props.kind === "date" ? "date" : props.kind === "email" ? "email" : props.kind === "tel" ? "tel" : "text"}
          inputMode={props.kind === "number" ? "decimal" : props.kind === "url" ? "url" : undefined}
          placeholder={props.kind === "tags" ? "comma, separated" : "placeholder" in props ? props.placeholder : undefined}
        />
      )}
      <Button size="icon" variant="ghost" className="size-8 shrink-0" onClick={commit} disabled={props.pending} aria-label="Save">
        {props.pending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
      </Button>
      <Button size="icon" variant="ghost" className="size-8 shrink-0" onClick={props.onCancel} disabled={props.pending} aria-label="Cancel">
        <X className="size-4" />
      </Button>
    </div>
  );
}

function Row({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-2 py-1.5 break-words sm:grid-cols-[9rem_minmax(0,1fr)]", className)}>
      <dt className="pt-1 text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}
