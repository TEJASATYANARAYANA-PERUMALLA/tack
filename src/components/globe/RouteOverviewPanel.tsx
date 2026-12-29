import React from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Bike,
  Car,
  Footprints,
  Loader2,
  Route,
  X,
} from 'lucide-react';
import type { GlobePlace } from '../../utils/globeExplorer';
import {
  formatRouteDistance,
  formatRouteDuration,
  type ComputedRouteDTO,
  type MapTravelMode,
} from '../../utils/map3dTypes';

interface RouteOverviewPanelProps {
  open: boolean;
  isDark: boolean;
  origin: GlobePlace | null;
  destination: GlobePlace | null;
  mode: MapTravelMode;
  loading: boolean;
  routes: ComputedRouteDTO[];
  selectedRouteId: string | null;
  warning: string | null;
  isPublicDemo: boolean;
  onClose: () => void;
  onSwap: () => void;
  onModeChange: (mode: MapTravelMode) => void;
  onCompute: () => void;
  onSelectRoute: (route: ComputedRouteDTO) => void;
  onClearRoute: () => void;
}

export function RouteOverviewPanel({
  open,
  isDark,
  origin,
  destination,
  mode,
  loading,
  routes,
  selectedRouteId,
  warning,
  isPublicDemo,
  onClose,
  onSwap,
  onModeChange,
  onCompute,
  onSelectRoute,
  onClearRoute,
}: RouteOverviewPanelProps) {
  if (!open) return null;

  const surface = isDark
    ? 'bg-slate-900/95 border-slate-700/80 text-slate-100'
    : 'bg-white/97 border-slate-200 text-slate-900';
  const divider = isDark ? 'border-slate-800' : 'border-slate-100';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const activeRoute = routes.find((r) => r.routeId === selectedRouteId) ?? routes[0] ?? null;

  return (
    <aside
      data-testid="route-overview-panel"
      aria-label="Route planner"
      className={`absolute left-3 sm:left-4 top-36 sm:top-32 z-20 w-[calc(100%-4.75rem)] max-w-sm max-h-[60vh] rounded-2xl border shadow-2xl backdrop-blur-md flex flex-col overflow-hidden ${surface}`}
    >
      <div className={`px-4 py-3 border-b flex items-center justify-between ${divider}`}>
        <div className="flex items-center gap-2">
          <Route className="w-4 h-4 text-blue-500" />
          <h2 className="text-sm font-semibold">Free Road Routing</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close route panel"
          className={`p-1 rounded-lg cursor-pointer ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {/* Origin / Destination Summary */}
        <div className={`rounded-xl border p-2.5 space-y-2 ${isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-slate-50/70'}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className={`text-[10px] uppercase tracking-wide font-semibold ${muted}`}>Origin</p>
              <p className="text-xs font-semibold truncate">
                {origin ? origin.name : 'Select a place & choose Set Origin'}
              </p>
            </div>
            <button
              type="button"
              onClick={onSwap}
              disabled={!origin || !destination}
              aria-label="Swap origin and destination"
              className="p-1.5 rounded-lg border border-slate-300/60 hover:bg-blue-500/10 disabled:opacity-40 cursor-pointer"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className={`border-t pt-2 ${divider}`}>
            <p className={`text-[10px] uppercase tracking-wide font-semibold ${muted}`}>Destination</p>
            <p className="text-xs font-semibold truncate">
              {destination ? destination.name : 'Search or click any city/landmark'}
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'driving', label: 'Drive', icon: Car },
              { id: 'walking', label: 'Walk', icon: Footprints },
              { id: 'cycling', label: 'Bike', icon: Bike },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onModeChange(id)}
              className={`py-1.5 px-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                mode === id
                  ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                  : isDark
                  ? 'border-slate-700 hover:bg-slate-800 text-slate-200'
                  : 'border-slate-200 hover:bg-slate-50 text-slate-700'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!origin || !destination || loading}
            onClick={onCompute}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Route className="w-3.5 h-3.5" />}
            {loading ? 'Calculating...' : 'Get Road Route'}
          </button>
          {routes.length > 0 && (
            <button
              type="button"
              onClick={onClearRoute}
              className={`px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'
              }`}
            >
              Clear
            </button>
          )}
        </div>

        {warning && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-2.5 flex items-start gap-2 text-[11px] text-amber-700 dark:text-amber-300">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{warning}</span>
          </div>
        )}

        {/* Route Cards */}
        {routes.length > 0 && (
          <div className="space-y-2">
            {routes.map((rt, idx) => {
              const selected = activeRoute?.routeId === rt.routeId;
              return (
                <button
                  key={rt.routeId}
                  type="button"
                  onClick={() => onSelectRoute(rt)}
                  className={`w-full text-left rounded-xl border p-2.5 transition-colors cursor-pointer ${
                    selected
                      ? isDark
                        ? 'border-[#00D6C9] bg-[#00D6C9]/15'
                        : 'border-[#087E8B] bg-[#00D6C9]/15'
                      : idx > 0
                      ? isDark
                        ? 'border-[#FF914D]/50 hover:bg-[#FF914D]/10'
                        : 'border-[#FF914D]/60 hover:bg-[#FF914D]/10'
                      : isDark
                      ? 'border-slate-800 hover:bg-slate-800'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{
                          backgroundColor: selected ? '#00D6C9' : idx > 0 ? '#FF914D' : '#087E8B',
                        }}
                        aria-hidden="true"
                      />
                      {rt.isRoadRouted
                        ? idx === 0
                          ? 'Primary Road Route'
                          : `Alternative ${idx}`
                        : 'Straight-Line Reference'}
                    </span>
                    <span
                      className={`text-xs font-bold tabular-nums ${
                        selected
                          ? isDark
                            ? 'text-[#00D6C9]'
                            : 'text-[#087E8B]'
                          : 'text-[#C25412]'
                      }`}
                    >
                      {rt.isRoadRouted ? formatRouteDuration(rt.durationSeconds) : '—'}
                    </span>
                  </div>
                  <p className={`text-[11px] mt-0.5 tabular-nums ${muted}`}>
                    {formatRouteDistance(rt.distanceMeters)}
                    {rt.cacheHit ? ' · Cached' : ''}
                  </p>
                </button>
              );
            })}

            {activeRoute && activeRoute.steps.length > 0 && (
              <div className={`pt-2 border-t ${divider}`}>
                <p className={`text-[11px] font-semibold mb-1.5 ${muted}`}>Key Directions</p>
                <ol className="space-y-1 max-h-36 overflow-y-auto pr-1 text-[11px]">
                  {activeRoute.steps.slice(0, 12).map((s, i) => (
                    <li key={`${i}-${s.name}`} className="flex items-start justify-between gap-2">
                      <span className="flex-1">{s.instruction}</span>
                      <span className={`font-mono tabular-nums shrink-0 ${muted}`}>
                        {formatRouteDistance(s.distanceMeters)}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <p className={`text-[10px] leading-snug ${muted}`}>
              {activeRoute?.disclaimer}
              {isPublicDemo ? ' (Public OSRM demo — light usage only.)' : ''}
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
