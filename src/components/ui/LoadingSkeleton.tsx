import React from 'react';

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading demonstration results">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl border border-slate-200 bg-white p-5 animate-pulse flex flex-col sm:flex-row gap-4 justify-between"
        >
          <div className="space-y-3 flex-1">
            <div className="h-4 w-44 bg-slate-200 rounded" />
            <div className="h-3 w-72 max-w-full bg-slate-100 rounded" />
            <div className="h-3 w-52 bg-slate-100 rounded" />
          </div>
          <div className="flex flex-col items-end justify-center gap-2 shrink-0">
            <div className="h-6 w-24 bg-slate-200 rounded" />
            <div className="h-9 w-28 bg-slate-100 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}
