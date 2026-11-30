import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * Dependency-free charts for the dashboard (server-rendered).
 * One series each, so one hue (chart-1, brand gold) and no legend. Every chart
 * has visible value labels and a table view. Hover tooltips are CSS-only; hit
 * areas are full-height columns.
 */
const BAR = "bg-chart-1";

export type Stat = { label: string; value: string; sub?: string; href?: string; key?: boolean };

/**
 * KPI ledger: one card ruled into cells by hairlines (gap-px over the border color).
 * Fraunces figures; only the `key` figure is gold.
 */
export function StatGrid({ stats }: { stats: Stat[] }) {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border lg:grid-cols-5">
      {stats.map((s) => {
        const body = (
          <>
            <p className="type-label">{s.label}</p>
            <p
              className={cn(
                "mt-2 font-display text-2xl leading-8 font-medium tracking-[-0.01em] tabular-nums lining-nums",
                s.key ? "text-gold" : "text-foreground",
              )}
            >
              {s.value}
            </p>
            {s.sub && <p className="mt-1 text-xs text-muted-foreground">{s.sub}</p>}
          </>
        );
        return s.href ? (
          <Link key={s.label} href={s.href} className="min-w-0 bg-card p-4 transition-colors outline-offset-[-2px] hover:bg-raised">
            {body}
          </Link>
        ) : (
          <div key={s.label} className="min-w-0 bg-card p-4">
            {body}
          </div>
        );
      })}
    </div>
  );
}

type Datum = { key: string; label: string; value: number; dot?: string };

function TableView({ data, unit }: { data: Datum[]; unit: string }) {
  return (
    <details className="mt-3 text-xs">
      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Show table</summary>
      <table className="mt-2 w-full">
        <tbody>
          {data.map((d) => (
            <tr key={d.key} className="border-b border-border last:border-0">
              <td className="py-1 text-muted-foreground">{d.label}</td>
              <td className="py-1 text-right tabular-nums">
                {d.value} {unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/** Vertical bars over time (days or weeks). Header shows the total and the peak. */
export function ColumnChart({ title, data, unit }: { title: string; data: Datum[]; unit: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((s, d) => s + d.value, 0);
  const peak = data.reduce((p, d) => (d.value > p.value ? d : p), data[0] ?? { key: "", label: "", value: 0 });
  const ticks = [0, Math.floor((data.length - 1) / 2), data.length - 1];

  return (
    <Card>
      <CardHeader className="gap-1 pb-2">
        <CardTitle>{title}</CardTitle>
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground tabular-nums">{total}</span> total
          {peak.value > 0 && ` · peak ${peak.value} on ${peak.label}`}
        </p>
      </CardHeader>
      <CardContent>
        <div role="img" aria-label={`${title}: ${total} ${unit} in total`} className="relative mt-3 flex h-32 items-end gap-[2px] border-b border-border">
          {/* recessive gridline at the max */}
          <span className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border" aria-hidden />
          <span className="pointer-events-none absolute -top-0.5 right-0 -translate-y-full text-[10px] text-muted-foreground tabular-nums" aria-hidden>
            {max}
          </span>
          {data.map((d) => (
            <div key={d.key} className="group relative flex h-full min-w-0 flex-1 items-end">
              <div
                className={cn("w-full rounded-t-[2px] group-hover:opacity-80", BAR, d.value === 0 && "opacity-0")}
                style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value ? 2 : 0 }}
              />
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md border border-border bg-popover px-2 py-1 text-xs whitespace-nowrap group-hover:block">
                <span className="text-muted-foreground">{d.label}</span> · <span className="font-medium tabular-nums">{d.value}</span> {unit}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-muted-foreground tabular-nums" aria-hidden>
          {ticks.map((i) => (
            <span key={i}>{data[i]?.label}</span>
          ))}
        </div>
        <TableView data={data} unit={unit} />
      </CardContent>
    </Card>
  );
}

/** Horizontal bars with direct labels: funnel stages (with status dots), countries. */
export function BarList({ title, data, unit, note, hrefFor }: { title: string; data: Datum[]; unit: string; note?: string; hrefFor?: (d: Datum) => string | undefined }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <Card>
      <CardHeader className="gap-1 pb-2">
        <CardTitle>{title}</CardTitle>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </CardHeader>
      <CardContent>
        {total === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No data yet.</p>
        ) : (
          <ul className="grid">
            {data.map((d) => {
              const href = hrefFor?.(d);
              const row = (
                <>
                  <span className="flex w-32 shrink-0 items-center gap-2 truncate text-[13px]">
                    {d.dot && <span aria-hidden className={cn("size-2 shrink-0 rounded-full", d.dot)} />}
                    <span className="truncate">{d.label}</span>
                  </span>
                  <span className="relative h-2 flex-1">
                    <span className={cn("absolute inset-y-0 left-0 rounded-[2px]", BAR)} style={{ width: `${(d.value / max) * 100}%`, minWidth: d.value ? 2 : 0 }} />
                  </span>
                  <span className="w-20 shrink-0 text-right text-[13px] tabular-nums">
                    <span className="font-medium">{d.value}</span>
                    <span className="ml-1.5 text-xs text-muted-foreground">{Math.round((d.value / total) * 100)}%</span>
                  </span>
                </>
              );
              const rowClass = "flex h-9 items-center gap-3";
              return (
                <li key={d.key} className="border-b border-border last:border-0">
                  {href ? (
                    <Link href={href} className={cn(rowClass, "-mx-2 px-2 outline-offset-[-2px] hover:bg-raised")} title={`${d.label}: ${d.value} ${unit}`}>
                      {row}
                    </Link>
                  ) : (
                    <div className={rowClass} title={`${d.label}: ${d.value} ${unit}`}>
                      {row}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
