import { Skeleton } from '@/components/ui/skeleton'

export default function StudentQuizzesLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Memuat daftar kuis">
      <div className="space-y-2">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>

      <div className="rounded-xl border bg-card p-5 space-y-3">
        <Skeleton className="h-6 w-80 max-w-full" />
        <Skeleton className="h-4 w-2/3 max-w-full" />
        <Skeleton className="h-20 w-full" />
      </div>

      {[1, 2].map((section) => (
        <section key={section} className="space-y-3">
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-16" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[1, 2].map((card) => (
              <div key={card} className="rounded-xl border bg-card p-4 space-y-3">
                <Skeleton className="h-5 w-24 rounded-full" />
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
