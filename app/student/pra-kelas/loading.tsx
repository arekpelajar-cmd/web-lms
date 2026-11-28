import { Skeleton } from "@/components/ui/skeleton";

export default function StudentPreClassLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Memuat pra-kelas">
      <div className="space-y-2">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {[1, 2].map((card) => (
          <div key={card} className="rounded-xl border bg-card p-5 space-y-3">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-24 w-full" />
          </div>
        ))}
      </div>

      <div className="rounded-xl border bg-card p-5 space-y-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    </div>
  );
}
