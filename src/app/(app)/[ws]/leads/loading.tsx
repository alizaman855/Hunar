import { Skeleton } from "@/components/ui/skeleton";

export default function LeadsLoading() {
  return (
    <div aria-busy="true" aria-label="Loading leads" className="flex flex-col gap-3">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-8 w-full max-w-64" />
      </div>
      <Skeleton className="h-8 w-full max-w-xl" />
      <Skeleton className="h-[60vh] w-full rounded-lg border border-border" />
    </div>
  );
}
