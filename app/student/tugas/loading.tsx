import { Skeleton } from "@/components/ui/skeleton";

export default function StudentAssignmentsLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Memuat daftar tugas">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>

      <div className="flex gap-2">
        {[1, 2, 3].map((filter) => (
          <Skeleton key={filter} className="h-9 w-24" />
        ))}
      </div>

      {[1, 2, 3].map((item) => (
        <div key={item} className="rounded-xl border bg-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-6 w-20" />
          </div>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-10 w-36" />
        </div>
      ))}
    </div>
  );
}
