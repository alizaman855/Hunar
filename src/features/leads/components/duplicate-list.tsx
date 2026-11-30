import Link from "next/link";
import { ExternalLink } from "lucide-react";
import type { DuplicateMatch } from "@/features/leads/dedupe";

const ON_LABEL = { email: "email", instagram: "Instagram", domain: "website" } as const;

export function DuplicateList({ matches }: { matches: Pick<DuplicateMatch, "id" | "businessName" | "workspaceHandle" | "workspaceSlug" | "matchedOn">[] }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {matches.map((m) => (
        <li key={m.id} className="flex items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2 text-sm">
          <span className="min-w-0">
            <span className="block truncate font-medium">{m.businessName}</span>
            <span className="text-xs text-muted-foreground">
              @{m.workspaceHandle} · same {m.matchedOn.map((o) => ON_LABEL[o]).join(", ")}
            </span>
          </span>
          <Link
            href={`/${m.workspaceSlug}/leads/${m.id}`}
            target="_blank"
            className="inline-flex shrink-0 items-center gap-1 rounded-sm text-xs text-gold hover:underline"
          >
            Open <ExternalLink className="size-3.5" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
