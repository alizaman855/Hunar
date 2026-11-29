"use client";

import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { LeadRow } from "@/features/leads/queries";

/** Lead filters live in the URL so views are shareable and survive back/forward. */
export type LeadFilters = {
  q: string;
  status: string[];
  type: string[];
  country: string[];
  source: string[];
  product: string[];
  tags: string[];
  due: boolean;
};

const LIST_KEYS = ["status", "type", "country", "source", "product", "tags"] as const;

export function parseFilters(params: URLSearchParams): LeadFilters {
  const list = (k: string) => params.get(k)?.split(",").filter(Boolean) ?? [];
  return {
    q: params.get("q") ?? "",
    status: list("status"),
    type: list("type"),
    country: list("country"),
    source: list("source"),
    product: list("product"),
    tags: list("tags"),
    due: params.get("due") === "1",
  };
}

export function filtersToQuery(f: LeadFilters): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  for (const k of LIST_KEYS) if (f[k].length) p.set(k, f[k].join(","));
  if (f.due) p.set("due", "1");
  const s = p.toString();
  return s ? `?${s}` : "";
}

export function hasActiveFilters(f: LeadFilters): boolean {
  return Boolean(f.q || f.due || LIST_KEYS.some((k) => f[k].length));
}

export const productKey = (p: string | null) => (p ?? "").trim().toLowerCase();

export function applyFilters(leads: LeadRow[], f: LeadFilters, dueBefore: number): LeadRow[] {
  const q = f.q.trim().toLowerCase();
  const sets = Object.fromEntries(LIST_KEYS.map((k) => [k, new Set(f[k])])) as Record<(typeof LIST_KEYS)[number], Set<string>>;

  return leads.filter((l) => {
    if (sets.status.size && !sets.status.has(l.status)) return false;
    if (sets.type.size && !sets.type.has(l.type)) return false;
    if (sets.country.size && !sets.country.has(l.country ?? "")) return false;
    if (sets.source.size && !sets.source.has(l.source)) return false;
    if (sets.product.size && !sets.product.has(productKey(l.productInterest))) return false;
    if (sets.tags.size && !l.tags.some((t) => sets.tags.has(t))) return false;
    if (f.due && !(l.nextFollowUpAt && new Date(l.nextFollowUpAt).getTime() <= dueBefore)) return false;
    if (q) {
      const hay = [l.businessName, l.contactPerson, l.email, l.instagram, l.website, l.phone, l.productInterest, l.notes, ...l.tags]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q.replace(/^@/, ""))) return false;
    }
    return true;
  });
}

export function useLeadFilters(): [LeadFilters, (next: Partial<LeadFilters>) => void, () => void] {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const filters = useMemo(() => parseFilters(new URLSearchParams(params.toString())), [params]);

  const update = useCallback(
    (next: Partial<LeadFilters>) => {
      router.replace(`${pathname}${filtersToQuery({ ...filters, ...next })}`, { scroll: false });
    },
    [filters, pathname, router],
  );
  const reset = useCallback(() => router.replace(pathname, { scroll: false }), [pathname, router]);

  return [filters, update, reset];
}
