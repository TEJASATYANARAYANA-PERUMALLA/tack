import React from 'react';
import {
  AlertCircle,
  Globe2,
  Loader2,
  MapPin,
  Compass,
  RefreshCw,
} from 'lucide-react';
import { FREE_MAP_ATTRIBUTION_TEXT, type GlobePlace } from '../../utils/globeExplorer';

export function MapLoadingState({ label = 'Loading free OpenFreeMap vector tiles...' }: { label?: string }) {
  return (
    <div
      className="pointer-events-none absolute bottom-12 left-4 z-20 inline-flex items-center gap-2 rounded-lg bg-slate-900/85 backdrop-blur-sm text-white px-3 py-1.5 text-xs font-medium shadow-md"
      aria-live="polite"
    >
      <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-300" />
      {label}
    </div>
  );
}

export function MapErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="absolute top-20 left-1/2 -translate-x-1/2 z-30 max-w-md w-[calc(100%-2rem)] rounded-xl bg-amber-50 border border-amber-200 text-amber-950 px-3.5 py-2.5 shadow-lg flex items-center gap-2.5 text-xs"
    >
      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
      <span className="flex-1">{message}</span>
      <button
        type="button"
        onClick={onRetry}
        className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-medium cursor-pointer shrink-0"
      >
        Retry
      </button>
    </div>
  );
}

export function MapFallback2D({
  reason,
  markers,
  itineraryStops,
  activeDestination,
  onSelectPlace,
  onRetry,
}: {
  reason: string;
  markers: GlobePlace[];
  itineraryStops: GlobePlace[];
  activeDestination: GlobePlace | null;
  onSelectPlace: (place: GlobePlace) => void;
  onRetry?: () => void;
}) {
  const list = itineraryStops.length > 0 ? itineraryStops : markers.slice(0, 12);

  return (
    <div
      data-testid="globe-2d-fallback"
      className="w-full h-full bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 overflow-y-auto"
    >
      <div className="max-w-2xl w-full rounded-2xl bg-slate-900 border border-slate-800 p-6 sm:p-8 shadow-2xl">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-300 flex items-center justify-center shrink-0">
            <Globe2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-white">2D Fallback View Active</h2>
            <p className="text-sm text-slate-300 mt-1 leading-relaxed">{reason}</p>
            <p className="text-xs text-slate-400 mt-2">
              All verified destination coordinates, saved trip stops, and search tools remain accessible below.
            </p>
          </div>
        </div>

        {activeDestination && (
          <div className="mt-5 rounded-xl bg-slate-800/70 border border-slate-700/80 p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-blue-300 font-medium">Selected destination</p>
              <p className="text-sm font-semibold text-white mt-0.5">{activeDestination.name}</p>
              <p className="text-xs text-slate-300 font-mono tabular-nums mt-0.5">
                {activeDestination.lat.toFixed(4)}° N, {activeDestination.lng.toFixed(4)}° E
              </p>
            </div>
            <Compass className="w-5 h-5 text-blue-400 shrink-0" />
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
          {list.map((place) => (
            <button
              key={place.id}
              type="button"
              onClick={() => onSelectPlace(place)}
              className="text-left rounded-xl bg-slate-800/50 hover:bg-slate-800 border border-slate-700/70 px-3.5 py-2.5 transition-colors flex items-center gap-2.5 cursor-pointer"
            >
              <MapPin className="w-4 h-4 text-blue-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">
                  {place.stopNumber ? `${place.stopNumber}. ${place.name}` : place.name}
                </p>
                <p className="text-[11px] text-slate-400 font-mono tabular-nums truncate">
                  {place.lat.toFixed(3)}, {place.lng.toFixed(3)}
                </p>
              </div>
            </button>
          ))}
        </div>

        <div className="mt-5 pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
          <span>{FREE_MAP_ATTRIBUTION_TEXT}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry 3D Map
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
