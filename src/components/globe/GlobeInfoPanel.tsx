import React from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  Building2,
  Compass,
  ExternalLink,
  MapPin,
  Navigation,
  TrafficCone,
  X,
} from 'lucide-react';
import type { SelectedBuildingPayload } from './TripMateGlobe3D';
import type { GlobePlace } from '../../utils/globeExplorer';

interface GlobeInfoPanelProps {
  place: GlobePlace | null;
  building: SelectedBuildingPayload | null;
  isDark: boolean;
  isSaved: boolean;
  onClose: () => void;
  onExplore3D: (place: GlobePlace) => void;
  onFindNearby: (place: GlobePlace) => void;
  onToggleSave: (place: GlobePlace) => void;
  onSetRouteOrigin?: (place: GlobePlace) => void;
}

export function GlobeInfoPanel({
  place,
  building,
  isDark,
  isSaved,
  onClose,
  onExplore3D,
  onFindNearby,
  onToggleSave,
  onSetRouteOrigin,
}: GlobeInfoPanelProps) {
  if (!place && !building) return null;

  const surface = isDark
    ? 'bg-slate-900/92 border-slate-700/80 text-slate-100'
    : 'bg-white/95 border-slate-200/90 text-slate-900';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const subtle = isDark ? 'text-slate-300' : 'text-slate-600';

  if (building && !place) {
    const { info, lat, lng } = building;
    return (
      <aside
        aria-label="Selected building details"
        className={`absolute left-3 sm:left-4 bottom-24 sm:bottom-24 z-20 w-[calc(100%-1.5rem)] max-w-sm rounded-2xl border shadow-2xl backdrop-blur-md p-4 ${surface}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Building2 className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className={`text-[11px] font-medium ${muted}`}>OpenStreetMap Footprint</p>
              <h2 className="text-sm font-semibold truncate mt-0.5">
                {info.name ?? 'Unnamed building'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close building info"
            className={`p-1.5 rounded-lg cursor-pointer ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className={`mt-3 text-xs space-y-1.5 ${subtle}`}>
          <p className="font-mono tabular-nums text-[11px]">
            {lat.toFixed(5)}°, {lng.toFixed(5)}°
          </p>
          {info.buildingType && (
            <p>
              Type: <span className="font-medium capitalize">{info.buildingType}</span>
            </p>
          )}
          <p>
            Height:{' '}
            <span className="font-medium tabular-nums">
              {info.hasMeasuredHeight && info.heightMeters
                ? `${Math.round(info.heightMeters)} m`
                : 'Not tagged in OpenStreetMap'}
            </span>
          </p>
          {info.levels && (
            <p>
              Levels: <span className="font-medium tabular-nums">{info.levels}</span>
            </p>
          )}
          <p className={`text-[11px] pt-1 ${info.hasMeasuredHeight ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
            {info.sourceLabel}
          </p>
        </div>
      </aside>
    );
  }

  if (!place) return null;

  return (
    <aside
      aria-label={`Details for ${place.name}`}
      className={`absolute left-3 sm:left-4 bottom-24 sm:bottom-24 z-20 w-[calc(100%-1.5rem)] max-w-sm rounded-2xl border shadow-2xl backdrop-blur-md p-4 ${surface}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-[11px] flex items-center gap-1.5 ${muted}`}>
            <span className="capitalize">{place.category.replace('_', ' ')}</span>
            {place.subtitle && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{place.subtitle}</span>
              </>
            )}
          </p>
          <h2 className="text-base font-semibold leading-snug mt-0.5">{place.name}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close destination panel"
          className={`p-1.5 rounded-lg shrink-0 cursor-pointer ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {place.description && (
        <p className={`text-xs mt-2 leading-relaxed line-clamp-3 ${subtle}`}>
          {place.description}
        </p>
      )}

      <div className={`mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] ${muted}`}>
        <span className="font-mono tabular-nums">
          {place.lat.toFixed(4)}°, {place.lng.toFixed(4)}°
        </span>
        {place.bestSeason && (
          <>
            <span aria-hidden="true">·</span>
            <span>Best: {place.bestSeason}</span>
          </>
        )}
      </div>

      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onExplore3D(place)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-medium cursor-pointer transition-colors"
        >
          <Navigation className="w-3.5 h-3.5" />
          Fly in 3D
        </button>
        <button
          type="button"
          onClick={() => onFindNearby(place)}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
            isDark
              ? 'border-slate-700 hover:bg-slate-800 text-slate-100'
              : 'border-slate-200 hover:bg-slate-100 text-slate-700'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          Nearby
        </button>
        <button
          type="button"
          onClick={() => onToggleSave(place)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
            isSaved
              ? 'border-blue-500 bg-blue-50 text-blue-700'
              : isDark
              ? 'border-slate-700 hover:bg-slate-800 text-slate-200'
              : 'border-slate-200 hover:bg-slate-100 text-slate-700'
          }`}
        >
          <Bookmark className="w-3.5 h-3.5" fill={isSaved ? 'currentColor' : 'none'} />
          {isSaved ? 'Saved' : 'Save'}
        </button>
        {onSetRouteOrigin && (
          <button
            type="button"
            onClick={() => onSetRouteOrigin(place)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
              isDark
                ? 'border-slate-700 hover:bg-slate-800 text-slate-200'
                : 'border-slate-200 hover:bg-slate-100 text-slate-700'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            Route
          </button>
        )}
      </div>

      <div className={`mt-3 pt-2.5 border-t flex items-center justify-between gap-2 text-[11px] ${isDark ? 'border-slate-800' : 'border-slate-100'} ${muted}`}>
        <span className="truncate">Source: {place.sourceName}</span>
        <div className="flex items-center gap-3 shrink-0">
          {place.detailRoute && (
            <Link
              to={place.detailRoute}
              className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Details
              <ExternalLink className="w-3 h-3" />
            </Link>
          )}
          <Link
            to={`/maps?q=${encodeURIComponent(place.city || place.name)}&traffic=1&view=3d`}
            className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400 hover:underline"
          >
            <TrafficCone className="w-3 h-3" />
            Traffic
          </Link>
          <Link
            to={`/planner?destination=${encodeURIComponent(place.city || place.name)}`}
            className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            <Compass className="w-3 h-3" />
            Plan
          </Link>
        </div>
      </div>
    </aside>
  );
}
