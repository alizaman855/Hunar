import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { TodaySection } from "@/features/dashboard/queries";

/** Today: what needs doing, each item a link. */
export function TodayPanel({ sections }: { sections: TodaySection[] }) {
  return (
    <Card>
      <CardHeader className="pb-0">
        <CardTitle className="text-base">Today</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
        {sections.map((s) => (
          <section key={s.key} aria-labelledby={`today-${s.key}`} className="min-w-0">
            <h3 id={`today-${s.key}`} className="mb-1 flex items-baseline justify-between gap-2 text-sm font-medium">
              <span>
                {s.label} <span className={s.total ? "text-gold tabular-nums" : "text-muted-foreground tabular-nums"}>{s.total}</span>
              </span>
              {s.allHref && s.total > s.items.length && (
                <Link href={s.allHref} className="text-xs font-normal text-muted-foreground hover:text-foreground hover:underline">
                  See all
                </Link>
              )}
            </h3>
            {s.items.length === 0 ? (
              <p className="text-xs text-muted-foreground">Nothing here.</p>
            ) : (
              <ul className="grid gap-0.5">
                {s.items.map((i) => (
                  <li key={i.id}>
                    <Link href={i.href} className="group block rounded px-1 py-0.5 -mx-1 hover:bg-muted/60">
                      <span className="block truncate text-sm group-hover:text-gold">{i.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">{i.detail}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </CardContent>
    </Card>
  );
}
