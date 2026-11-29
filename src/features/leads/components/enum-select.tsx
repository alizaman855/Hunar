"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Props<T extends string> = {
  value: T | null;
  onChange: (value: T) => void;
  options: readonly T[];
  labels: Record<T, string>;
  placeholder?: string;
  id?: string;
  className?: string;
  disabled?: boolean;
};

export function EnumSelect<T extends string>({ value, onChange, options, labels, placeholder, id, className, disabled }: Props<T>) {
  return (
    <Select value={value ?? undefined} onValueChange={(v) => onChange(v as T)} disabled={disabled}>
      <SelectTrigger id={id} className={className ?? "w-full"}>
        <SelectValue placeholder={placeholder ?? "Select…"} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o} value={o}>
            {labels[o]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
