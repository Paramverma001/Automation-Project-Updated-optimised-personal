/** Lightweight loading skeleton for route Suspense and data fetching */
export function PageSkeleton({ rows = 6 }) {
  return (
    <div className="animate-pulse space-y-4 p-4 max-w-6xl mx-auto" aria-busy="true" aria-label="Loading">
      <div className="h-8 bg-gray-200 rounded-lg w-1/3" />
      <div className="h-4 bg-gray-100 rounded w-2/3" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mt-6">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 bg-gray-100 rounded-xl" />
        ))}
      </div>
      <div className="h-64 bg-gray-100 rounded-xl mt-4" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-12 bg-gray-50 rounded-lg" />
      ))}
    </div>
  );
}

export function TableSkeleton({ cols = 8, rows = 8 }) {
  return (
    <div className="animate-pulse border border-gray-200 rounded-lg overflow-hidden" aria-busy="true" aria-label="Loading table">
      <div className="flex gap-2 p-3 bg-gray-50 border-b">
        {Array.from({ length: cols }).map((_, i) => (
          <div key={i} className="h-4 bg-gray-200 rounded flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-2 p-3 border-b border-gray-100">
          {Array.from({ length: cols }).map((_, c) => (
            <div key={c} className="h-4 bg-gray-100 rounded flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}
