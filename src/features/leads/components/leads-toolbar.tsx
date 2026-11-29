"use client";

import { useEffect, useMemo, useState } from "react";
import { BellRing, Search, X } from "lucide-react";
import { countryFlag, countryName } from "@/lib/countries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LEAD_SOURCE_LABEL, LEAD_SOURCES, LEAD_STATUS_LABEL, LEAD_STATUSES, LEAD_TYPE_LABEL, LEAD_TYPES } from "@/features/leads/constants";
import { hasActiveFilters, productKey, type LeadFilters } from "@/features/leads/filters";
import type { LeadRow } from "@/features/leads/queries";
import { FacetedFilter, type FacetOption } from "@/features/leads/components/faceted-filter";
import { cn } from "@/lib/utils";

type Props = {
  leads: LeadRow[];
  filters: LeadFilters;
  onChange: (next: Partial<LeadFilters>) => void;
  onReset: () => void;
  dueCount: number;
  /** Hide the status facet on the board, where columns are statuses. */
  hideStatus?: boolean;
  children?: React.ReactNode;
};

function count<T>(leads: LeadRow[], key: (l: LeadRow) => T | T[]) {
  const m = new Map<T, number>();
  for (const l of leads) {
    const v = key(l);
    for (const x of Array.isArray(v) ? v : [v]) m.set(x, (m.get(x) ?? 0) + 1);
  }
  return m;
}

export function LeadsToolbar({ leads, filters, onChange, onReset, dueCount, hideStatus, children }: Props) {
  const [q, setQ] = useState(filters.q);

  // Debounce search → URL.
  useEffect(() => {
    if (q === filters.q) return;
    const t = setTimeout(() => onChange({ q }), 250);
    return () => clearTimeout(t);
  }, [q, filters.q, onChange]);
  useEffect(() => setQ(filters.q), [filters.q]);

  const facets = useMemo(() => {
    const enumFacet = <T extends string>(values: readonly T[], labels: Record<T, string>, key: (l: LeadRow) => T): FacetOption[] => {
      const c = count(leads, key);
      return values.filter((v) => c.has(v)).map((v) => ({ value: v, label: labels[v], count: c.get(v) ?? 0 }));
    };
    const countries = count(leads, (l) => l.country ?? "");
    const products = new Map<string, { label: string; count: number }>();
    for (const l of leads) {
      if (!l.productInterest) continue;
      const k = productKey(l.productInterest);
      const e = products.get(k);
      products.set(k, { label: e?.label ?? l.productInterest.trim(), count: (e?.count ?? 0) + 1 });
    }
    const tags = count(leads, (l) => l.tags);

    return {
      status: enumFacet(LEAD_STATUSES, LEAD_STATUS_LABEL, (l) => l.status),
      type: enumFacet(LEAD_TYPES, LEAD_TYPE_LABEL, (l) => l.type),
      source: enumFacet(LEAD_SOURCES, LEAD_SOURCE_LABEL, (l) => l.source),
      country: [...countries.entries()]
        .map(([code, n]) => ({ value: code, label: code ? `${countryFlag(code)} ${countryName(code)}` : "No country", count: n }))
        .sort((a, b) => b.count - a.count),
      product: [...products.entries()].map(([value, v]) => ({ value, ...v })).sort((a, b) => b.count - a.count),
      tags: [...tags.entries()].map(([t, n]) => ({ value: t, label: t, count: n })).sort((a, b) => b.count - a.count),
    };
  }, [leads]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, email, @handle…"
            className="h-8 pl-8"
            aria-label="Search leads"
          />
        </div>
        <Button
          size="sm"
          variant={filters.due ? "default" : "outline"}
          className={cn("h-8", !filters.due && "border-dashed")}
          onClick={() => onChange({ due: !filters.due })}
          aria-pressed={filters.due}
        >
          <BellRing className="size-4" /> Follow-up due
          {dueCount > 0 && (
            <span className={cn("rounded px-1 text-xs tabular-nums", filters.due ? "bg-black/15" : "bg-primary/20 text-gold")}>
              {dueCount}
            </span>
          )}
        </Button>
        <div className="ml-auto flex items-center gap-2">{children}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!hideStatus && (
          <FacetedFilter title="Status" options={facets.status} selected={filters.status} onChange={(status) => onChange({ status })} />
        )}
        <FacetedFilter title="Type" options={facets.type} selected={filters.type} onChange={(type) => onChange({ type })} />
        <FacetedFilter title="Country" options={facets.country} selected={filters.country} onChange={(country) => onChange({ country })} />
        <FacetedFilter title="Source" options={facets.source} selected={filters.source} onChange={(source) => onChange({ source })} />
        {facets.product.length > 0 && (
          <FacetedFilter title="Product" options={facets.product} selected={filters.product} onChange={(product) => onChange({ product })} />
        )}
        {facets.tags.length > 0 && (
          <FacetedFilter title="Tags" options={facets.tags} selected={filters.tags} onChange={(tags) => onChange({ tags })} />
        )}
        {hasActiveFilters(filters) && (
          <Button variant="ghost" size="sm" className="h-8" onClick={onReset}>
            Reset <X className="size-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
