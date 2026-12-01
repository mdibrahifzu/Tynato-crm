'use client'

const GRID =
  'xl:grid xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1.5fr)_minmax(0,0.9fr)_minmax(0,1fr)_minmax(0,1.6fr)_184px] xl:items-center xl:gap-4'

/** Placeholder rows shown while the first page loads. This is a visual count,
 *  not a data limit: the real page size comes from list-config. */
const PLACEHOLDER_ROWS = 6

function Bar({ className }: { className: string }) {
  return <div className={`animate-pulse rounded bg-white/10 ${className}`} />
}

export function LeadListSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading leads"
      className="divide-y divide-white/5 overflow-hidden rounded-xl border"
      style={{ borderColor: 'var(--border-soft)' }}
    >
      {Array.from({ length: PLACEHOLDER_ROWS }).map((_, index) => (
        <div key={index} className={`grid gap-4 px-4 py-4 xl:py-3 ${GRID}`}>
          <div className="space-y-2">
            <Bar className="h-3.5 w-3/5" />
            <Bar className="h-3 w-2/5 bg-white/[0.06]" />
          </div>
          <div className="space-y-2">
            <Bar className="h-3 w-4/5" />
            <Bar className="h-3 w-3/5 bg-white/[0.06]" />
          </div>
          <Bar className="h-3 w-4/5" />
          <Bar className="h-7 w-full" />
          <Bar className="h-7 w-full bg-white/[0.06]" />
          <div className="flex gap-1.5">
            <Bar className="h-8 flex-1" />
            <Bar className="h-8 flex-1" />
            <Bar className="h-8 flex-1" />
          </div>
        </div>
      ))}
      <span className="sr-only">Loading leads…</span>
    </div>
  )
}