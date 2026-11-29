import { notFound } from "next/navigation";
import { Construction } from "lucide-react";
import { NAV_ITEMS } from "@/components/layout/nav-config";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { getWorkspaceContext, requireWorkspace } from "@/server/auth/guards";

/**
 * Temporary placeholder for nav sections that later phases will build.
 * Real routes (e.g. app/(app)/[ws]/leads/page.tsx) take precedence over this catch-all.
 */
const PHASE: Record<string, number> = {
  "/leads": 2,
  "/outreach/templates": 3,
  "/outreach/emails": 3,
  "/outreach/unassigned": 4,
  "/outreach/sequences": 4,
  "/outreach/dm-tasks": 5,
  "/quotes": 6,
  "/samples": 6,
  "/orders": 6,
  "/suppliers": 6,
  "/content": 7,
  "/settings": 9,
};

type Props = { params: Promise<{ ws: string; section: string[] }> };

export default async function PlaceholderPage({ params }: Props) {
  const { ws, section } = await params;
  const href = `/${section.join("/")}`;
  const item = NAV_ITEMS.find((i) => i.href === href);
  if (!item) notFound();

  if (item.workspaceOnly) await requireWorkspace(ws);
  else await getWorkspaceContext(ws);

  return (
    <>
      <PageHeader title={item.label} />
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
          <Construction className="size-8 text-gold" />
          <p className="font-medium">Coming in phase {PHASE[href] ?? "—"}</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            This section is part of the build plan and will appear here once that phase ships.
          </p>
        </CardContent>
      </Card>
    </>
  );
}
