import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { TodaySection } from "@/features/dashboard/queries";

/** Today: what needs doing, each item a link. Dense ledger rows under small labels. */
export function TodayPanel({ sections }: { sections: TodaySection[] }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Today</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-x-8 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
        {sections.map((s) => (
          <section key={s.key} aria-labelledby={`today-${s.key}`} className="min-w-0">
            <h3 id={`today-${s.key}`} className="flex items-baseline justify-between gap-2 border-b border-border pb-2">
              <span className="type-label">
                {s.label}{" "}
                <span className={s.total ? "ml-1 text-gold tabular-nums" : "ml-1 tabular-nums"}>{s.total}</span>
              </span>
              {s.allHref && s.total > s.items.length && (
                <Link href={s.allHref} className="text-xs text-muted-foreground hover:text-foreground hover:underline">
                  See all
                </Link>
              )}
            </h3>
            {s.items.length === 0 ? (
              <p className="pt-2 text-[13px] text-subtle">Nothing here.</p>
            ) : (
              <ul className="grid">
                {s.items.map((i) => (
                  <li key={i.id} className="border-b border-border last:border-0">
                    <Link href={i.href} className="-mx-2 block px-2 py-2 outline-offset-[-2px] hover:bg-raised">
                      <span className="block truncate text-sm">{i.title}</span>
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
