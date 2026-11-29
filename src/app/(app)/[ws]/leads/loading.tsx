import { Skeleton } from "@/components/ui/skeleton";

export default function LeadsLoading() {
  return (
    <div aria-busy="true" aria-label="Loading leads" className="flex flex-col gap-4">
      <div className="flex items-end justify-between">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-8 w-64" />
      </div>
      <Skeleton className="h-8 w-full max-w-xl" />
      <Skeleton className="h-[60vh] w-full rounded-lg" />
    </div>
  );
}
