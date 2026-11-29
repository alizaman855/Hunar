import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * Dependency-free charts for the dashboard (server-rendered).
 * One series each, so one hue (validated amber: #f2a600 light / #d28e05 dark) and no legend.
 * The light-mode amber is < 3:1 on white, so every chart has visible value labels and a
 * table view. Hover tooltips are CSS-only; hit areas are full-height columns.
 */
const BAR = "bg-[#f2a600] dark:bg-[#d28e05]";

export function StatTile({ label, value, sub, href }: { label: string; value: string; sub?: string; href?: string }) {
  const body = (
    <>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
    </>
  );
  return href ? (
    <Link href={href} className="rounded-lg border bg-card p-3 transition-colors hover:border-gold">
      {body}
    </Link>
  ) : (
    <div className="rounded-lg border bg-card p-3">{body}</div>
  );
}

type Datum = { key: string; label: string; value: number };

function TableView({ data, unit }: { data: Datum[]; unit: string }) {
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Show table</summary>
      <table className="mt-1 w-full">
        <tbody>
          {data.map((d) => (
            <tr key={d.key} className="border-b border-border/50 last:border-0">
              <td className="py-0.5 text-muted-foreground">{d.label}</td>
              <td className="py-0.5 text-right tabular-nums">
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
      <CardHeader className="pb-0">
        <CardTitle className="text-sm">{title}</CardTitle>
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground tabular-nums">{total}</span> total
          {peak.value > 0 && ` · peak ${peak.value} on ${peak.label}`}
        </p>
      </CardHeader>
      <CardContent>
        <div role="img" aria-label={`${title}: ${total} ${unit} in total`} className="relative flex h-32 items-end gap-[2px] border-b border-border">
          {/* recessive gridline at the max */}
          <span className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border/60" aria-hidden />
          <span className="pointer-events-none absolute -top-0.5 right-0 -translate-y-full text-[10px] text-muted-foreground tabular-nums" aria-hidden>
            {max}
          </span>
          {data.map((d) => (
            <div key={d.key} className="group relative flex h-full min-w-0 flex-1 items-end">
              <div
                className={cn("w-full rounded-t-[4px] group-hover:opacity-80", BAR, d.value === 0 && "opacity-0")}
                style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value ? 2 : 0 }}
              />
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded border bg-popover px-2 py-1 text-xs whitespace-nowrap shadow-md group-hover:block">
                <span className="text-muted-foreground">{d.label}</span> · <span className="font-medium tabular-nums">{d.value}</span> {unit}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-muted-foreground" aria-hidden>
          {ticks.map((i) => (
            <span key={i}>{data[i]?.label}</span>
          ))}
        </div>
        <TableView data={data} unit={unit} />
      </CardContent>
    </Card>
  );
}

/** Horizontal bars with direct labels: funnel stages, countries. */
export function BarList({ title, data, unit, note, hrefFor }: { title: string; data: Datum[]; unit: string; note?: string; hrefFor?: (d: Datum) => string | undefined }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <Card>
      <CardHeader className="pb-0">
        <CardTitle className="text-sm">{title}</CardTitle>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </CardHeader>
      <CardContent>
        {total === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No data yet.</p>
        ) : (
          <ul className="grid gap-1.5">
            {data.map((d) => {
              const href = hrefFor?.(d);
              const row = (
                <>
                  <span className="w-28 shrink-0 truncate text-xs text-muted-foreground">{d.label}</span>
                  <span className="relative h-5 flex-1">
                    <span className={cn("absolute inset-y-0 left-0 rounded-r-[4px]", BAR)} style={{ width: `${(d.value / max) * 100}%`, minWidth: d.value ? 2 : 0 }} />
                  </span>
                  <span className="w-20 shrink-0 text-right text-xs tabular-nums">
                    <span className="font-medium">{d.value}</span>
                    <span className="ml-1 text-muted-foreground">{Math.round((d.value / total) * 100)}%</span>
                  </span>
                </>
              );
              return (
                <li key={d.key}>
                  {href ? (
                    <Link href={href} className="flex items-center gap-2 rounded hover:bg-muted/60" title={`${d.label}: ${d.value} ${unit}`}>
                      {row}
                    </Link>
                  ) : (
                    <div className="flex items-center gap-2" title={`${d.label}: ${d.value} ${unit}`}>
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
