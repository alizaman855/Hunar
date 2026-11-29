import Link from "next/link";
import { Suspense } from "react";
import { Upload } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { LeadFormDialog } from "@/features/leads/components/lead-form-dialog";
import { LeadsViewToggle } from "@/features/leads/components/leads-view-toggle";

export function LeadsPageHeader({ ws, handle, view }: { ws: string; handle: string; view: "table" | "board" }) {
  return (
    <PageHeader
      title="Leads"
      description={`@${handle}`}
      actions={
        <>
          <Suspense>
            <LeadsViewToggle ws={ws} view={view} />
          </Suspense>
          <Button asChild size="sm" variant="outline">
            <Link href={`/${ws}/leads/import`}>
              <Upload className="size-4" /> Import
            </Link>
          </Button>
          <LeadFormDialog ws={ws} />
        </>
      }
    />
  );
}
