export function SmartPlannerSkeleton() {
  return (
    <div
      className="space-y-4"
      aria-busy="true"
      aria-label="Generating intelligent itinerary"
      data-testid="smart-planner-skeleton"
    >
      {/* Summary & Weather strip skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="md:col-span-2 bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-2 flex-1">
              <div className="h-5 w-56 bg-slate-200 rounded animate-pulse" />
              <div className="h-3 w-72 bg-slate-100 rounded animate-pulse" />
            </div>
            <div className="space-y-2 text-right">
              <div className="h-3 w-20 bg-slate-100 rounded animate-pulse ml-auto" />
              <div className="h-6 w-24 bg-slate-200 rounded animate-pulse ml-auto" />
            </div>
          </div>
          <div className="h-px bg-slate-100" />
          <div className="flex items-center justify-between">
            <div className="h-3 w-44 bg-slate-100 rounded animate-pulse" />
            <div className="h-3 w-32 bg-slate-100 rounded animate-pulse" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
          <div className="h-3 w-24 bg-slate-200 rounded animate-pulse" />
          <div className="h-6 w-16 bg-slate-200 rounded animate-pulse" />
          <div className="h-3 w-32 bg-slate-100 rounded animate-pulse" />
          <div className="h-7 w-full bg-slate-100 rounded-lg animate-pulse mt-2" />
        </div>
      </div>

      {/* Tabbed split-view skeleton */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="flex gap-2 px-3 py-2.5 border-b border-slate-200">
          {[88, 60, 68, 56, 68, 52, 48].map((w, idx) => (
            <div
              key={idx}
              className="h-6 bg-slate-100 rounded animate-pulse"
              style={{ width: `${w}px` }}
            />
          ))}
        </div>

        <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-6 h-6 rounded-full bg-slate-200 animate-pulse shrink-0" />
                  <div className="h-4 w-48 bg-slate-200 rounded animate-pulse" />
                </div>
                <div className="h-3 w-36 bg-slate-100 rounded animate-pulse ml-8" />
                <div className="h-3 w-full bg-slate-100 rounded animate-pulse" />
              </div>
            ))}
          </div>
          <div className="lg:col-span-6">
            <div className="h-[460px] lg:h-[520px] rounded-xl bg-slate-100 border border-slate-200 animate-pulse flex items-center justify-center">
              <span className="text-xs text-slate-400">
                Fetching RAG citations, Open-Meteo weather &amp; OSRM map routes...
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
