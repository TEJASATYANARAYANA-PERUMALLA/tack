import React, { useState } from 'react';
import {
  Box,
  Compass,
  Crosshair,
  Globe2,
  Layers,
  Map,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Satellite,
  SlidersHorizontal,
} from 'lucide-react';
import {
  FREE_MAP_STYLES,
  type FreeMapStyleId,
  type GlobeDimensionMode,
  type GlobeViewMode,
} from '../../utils/globeExplorer';

interface GlobeControlPanelProps {
  styleId: FreeMapStyleId;
  viewMode: GlobeViewMode;
  dimensionMode: GlobeDimensionMode;
  bearing: number;
  isFullscreen: boolean;
  locatingUser: boolean;
  settingsOpen?: boolean;
  largerControls?: boolean;
  satelliteAvailable?: boolean;
  onStyleChange: (id: FreeMapStyleId) => void;
  onGlobeView: () => void;
  onCityView: () => void;
  onToggleDimension: (mode: GlobeDimensionMode) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetNorth: () => void;
  onResetCamera: () => void;
  onToggleFullscreen: () => void;
  onRequestLocation: () => void;
  onToggleSettings?: () => void;
}

export function GlobeControlPanel({
  styleId,
  viewMode,
  dimensionMode,
  bearing,
  isFullscreen,
  locatingUser,
  settingsOpen = false,
  largerControls = false,
  satelliteAvailable = false,
  onStyleChange,
  onGlobeView,
  onCityView,
  onToggleDimension,
  onZoomIn,
  onZoomOut,
  onResetNorth,
  onResetCamera,
  onToggleFullscreen,
  onRequestLocation,
  onToggleSettings,
}: GlobeControlPanelProps) {
  const [stylesOpen, setStylesOpen] = useState(false);
  const [confirmGeoOpen, setConfirmGeoOpen] = useState(false);

  const isDark = styleId === 'dark';
  const surface = isDark
    ? 'bg-slate-900/90 border-slate-700 text-slate-100'
    : 'bg-white/95 border-slate-200 text-slate-800';
  const divider = isDark ? 'border-slate-700/80' : 'border-slate-200';
  const btnHover = isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100';
  const activeBtn = isDark ? 'bg-[#0A84FF] text-white' : 'bg-[#007AFF] text-white';

  return (
    <div
      className="absolute right-3 sm:right-4 top-3 sm:top-4 z-20 flex flex-col items-end gap-2 pointer-events-none"
      aria-label="3D Map controls"
    >
      {/* View & Dimension Segmented Switchers */}
      <div
        className={`pointer-events-auto rounded-2xl border shadow-lg backdrop-blur-xl p-1 flex flex-col gap-1 ${surface}`}
      >
        <button
          type="button"
          onClick={onGlobeView}
          aria-label="Switch to Globe view"
          title="3D Globe View"
          className={`min-w-[40px] min-h-[38px] px-2.5 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
            viewMode === 'globe' ? activeBtn : btnHover
          }`}
        >
          <Globe2 className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Globe</span>
        </button>
        <button
          type="button"
          onClick={onCityView}
          aria-label="Switch to City view"
          title="3D City View"
          className={`min-w-[40px] min-h-[38px] px-2.5 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
            viewMode === 'city' ? activeBtn : btnHover
          }`}
        >
          <Map className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">City</span>
        </button>
      </div>

      {/* 2D / 3D Mode */}
      <div
        className={`pointer-events-auto rounded-2xl border shadow-lg backdrop-blur-xl p-1 flex flex-col gap-1 ${surface}`}
      >
        <button
          type="button"
          onClick={() => onToggleDimension('3d')}
          aria-label="Enable 3D buildings and tilt"
          aria-pressed={dimensionMode === '3d'}
          title="3D Extruded Buildings"
          className={`min-w-[40px] min-h-[38px] px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
            dimensionMode === '3d' ? activeBtn : btnHover
          }`}
        >
          <Box className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">3D</span>
        </button>
        <button
          type="button"
          onClick={() => onToggleDimension('2d')}
          aria-label="Switch to 2D flat mode"
          aria-pressed={dimensionMode === '2d'}
          title="2D Flat View"
          className={`min-w-[40px] min-h-[38px] px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap ${
            dimensionMode === '2d' ? activeBtn : btnHover
          }`}
        >
          2D
        </button>
      </div>

      {/* Camera Tools */}
      <div
        className={`pointer-events-auto rounded-2xl border shadow-lg backdrop-blur-xl flex flex-col overflow-hidden ${surface}`}
      >
        <button
          type="button"
          onClick={onZoomIn}
          aria-label="Zoom in"
          title="Zoom in"
          className={`${largerControls ? 'w-12 h-12' : 'w-10 h-10 sm:w-11 sm:h-10'} flex items-center justify-center border-b transition-colors cursor-pointer ${divider} ${btnHover}`}
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onZoomOut}
          aria-label="Zoom out"
          title="Zoom out"
          className={`${largerControls ? 'w-12 h-12' : 'w-10 h-10 sm:w-11 sm:h-10'} flex items-center justify-center border-b transition-colors cursor-pointer ${divider} ${btnHover}`}
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onResetNorth}
          aria-label={`Reset compass north (current bearing ${bearing} degrees)`}
          title="Reset north"
          className={`${largerControls ? 'w-12 h-12' : 'w-10 h-10 sm:w-11 sm:h-10'} flex items-center justify-center border-b transition-colors cursor-pointer ${divider} ${btnHover}`}
        >
          <Compass
            className="w-4 h-4 transition-transform duration-200"
            style={{ transform: `rotate(${-bearing}deg)` }}
          />
        </button>
        <button
          type="button"
          onClick={onResetCamera}
          aria-label="Reset camera view"
          title="Reset camera"
          className={`${largerControls ? 'w-12 h-12' : 'w-10 h-10 sm:w-11 sm:h-10'} flex items-center justify-center border-b transition-colors cursor-pointer ${divider} ${btnHover}`}
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setConfirmGeoOpen((v) => !v);
            setStylesOpen(false);
          }}
          disabled={locatingUser}
          aria-label="Use my current location"
          title="Current location (permission required)"
          className={`${largerControls ? 'w-12 h-12' : 'w-10 h-10 sm:w-11 sm:h-10'} flex items-center justify-center border-b transition-colors cursor-pointer disabled:opacity-50 ${divider} ${btnHover}`}
        >
          <Crosshair className={`w-4 h-4 ${locatingUser ? 'animate-pulse text-[#0A84FF]' : ''}`} />
        </button>
        <button
          type="button"
          onClick={() => {
            setStylesOpen((v) => !v);
            setConfirmGeoOpen(false);
          }}
          aria-label="Choose map appearance"
          aria-expanded={stylesOpen}
          title="Map appearance"
          className={`${largerControls ? 'w-12 h-12' : 'w-10 h-10 sm:w-11 sm:h-10'} flex items-center justify-center border-b transition-colors cursor-pointer ${divider} ${
            stylesOpen ? activeBtn : btnHover
          }`}
        >
          <Layers className="w-4 h-4" />
        </button>
        {onToggleSettings && (
          <button
            type="button"
            onClick={() => {
              setStylesOpen(false);
              setConfirmGeoOpen(false);
              onToggleSettings();
            }}
            aria-label="Open map settings"
            aria-expanded={settingsOpen}
            title="Map settings & layers"
            className={`${largerControls ? 'w-12 h-12' : 'w-10 h-10 sm:w-11 sm:h-10'} flex items-center justify-center border-b transition-colors cursor-pointer ${divider} ${
              settingsOpen ? activeBtn : btnHover
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          className={`${largerControls ? 'w-12 h-12' : 'w-10 h-10 sm:w-11 sm:h-10'} flex items-center justify-center transition-colors cursor-pointer ${btnHover}`}
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Appearance Selector Popover with Swatches */}
      {stylesOpen && (
        <div
          role="menu"
          aria-label="Map appearance presets"
          className={`pointer-events-auto absolute right-14 sm:right-20 top-12 w-64 rounded-2xl border shadow-2xl backdrop-blur-xl p-2 space-y-1 ${surface}`}
        >
          <p className={`px-2 pt-1 pb-1 text-[11px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Map Appearance
          </p>
          {FREE_MAP_STYLES.map((opt) => {
            const active = styleId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  onStyleChange(opt.id);
                  setStylesOpen(false);
                }}
                className={`w-full text-left px-2.5 py-2 rounded-xl flex items-start gap-2.5 transition-colors cursor-pointer ${
                  active ? activeBtn : btnHover
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`mt-0.5 w-7 h-7 rounded-lg overflow-hidden shrink-0 grid grid-cols-2 grid-rows-2 border ${
                    active ? 'border-white/60' : isDark ? 'border-slate-600' : 'border-slate-300'
                  }`}
                >
                  <span style={{ backgroundColor: opt.swatch.land }} />
                  <span style={{ backgroundColor: opt.swatch.water }} />
                  <span style={{ backgroundColor: opt.swatch.park }} />
                  <span style={{ backgroundColor: opt.swatch.accent }} />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold leading-tight">{opt.label}</span>
                  <span
                    className={`block text-[11px] mt-0.5 leading-snug ${
                      active ? 'text-blue-100' : isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    {opt.description}
                  </span>
                </span>
              </button>
            );
          })}

          <div
            className={`mt-1 pt-1.5 border-t px-2.5 py-2 rounded-xl flex items-start gap-2.5 opacity-60 ${divider}`}
            aria-disabled="true"
          >
            <span
              className={`mt-0.5 w-7 h-7 rounded-lg shrink-0 flex items-center justify-center border ${
                isDark ? 'border-slate-700 bg-slate-800 text-slate-400' : 'border-slate-200 bg-slate-100 text-slate-500'
              }`}
            >
              <Satellite className="w-3.5 h-3.5" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-semibold leading-tight">
                Satellite · {satelliteAvailable ? 'Available' : 'Unavailable'}
              </span>
              <span className={`block text-[10px] mt-0.5 leading-snug ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Requires a licensed global imagery source.
              </span>
            </span>
          </div>
        </div>
      )}

      {/* Explicit Permission Confirmation for Geolocation */}
      {confirmGeoOpen && (
        <div
          role="dialog"
          aria-label="Location permission confirmation"
          className={`pointer-events-auto absolute right-14 sm:right-20 top-40 w-64 rounded-2xl border shadow-2xl backdrop-blur-xl p-3.5 ${surface}`}
        >
          <p className="text-xs font-semibold">Share your location?</p>
          <p className={`text-[11px] mt-1 leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
            YatraSaathi only requests your GPS location after you confirm here. Coordinates stay in your browser session.
          </p>
          <div className="mt-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmGeoOpen(false)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${btnHover}`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmGeoOpen(false);
                onRequestLocation();
              }}
              className="px-3 py-1.5 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-medium cursor-pointer"
            >
              Allow &amp; Locate
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
