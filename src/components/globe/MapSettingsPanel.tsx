import React from 'react';
import {
  Accessibility,
  Building2,
  Cpu,
  Eye,
  Layers,
  Mountain,
  RotateCcw,
  Satellite,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { FREE_MAP_STYLES, type MapPerformanceMode } from '../../utils/globeExplorer';
import {
  DEFAULT_MAP_VISUAL_OPTIONS,
  type Map3DPreferences,
  type MapVisualOptions,
  type PublicMapConfigDTO,
} from '../../utils/map3dTypes';

interface MapSettingsPanelProps {
  open: boolean;
  isDark: boolean;
  isAuthenticated: boolean;
  prefs: Map3DPreferences;
  config: PublicMapConfigDTO | null;
  saving: boolean;
  onClose: () => void;
  onChange: (patch: Partial<Map3DPreferences>) => void;
  onVisualChange?: (patch: Partial<MapVisualOptions>) => void;
  onLayerChange: (key: keyof Map3DPreferences['layers'], value: boolean) => void;
  onAccessibilityChange: (
    key: keyof Map3DPreferences['accessibility'],
    value: boolean
  ) => void;
  onResetDefaults: () => void;
}

function ToggleRow({
  label,
  description,
  checked,
  disabled,
  badge,
  isDark,
  onToggle,
}: {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  badge?: string;
  isDark: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span className={`text-xs font-medium ${disabled ? 'opacity-50' : ''}`}>{label}</span>
          {badge && (
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {badge}
            </span>
          )}
        </div>
        {description && (
          <p className={`text-[11px] leading-snug mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {description}
          </p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onToggle(!checked)}
        className={`relative shrink-0 w-9 h-5 rounded-full transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
          checked ? 'bg-[#007AFF]' : isDark ? 'bg-slate-700' : 'bg-slate-300'
        }`}
      >
        <span
          className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
            checked ? 'left-4.5' : 'left-0.5'
          }`}
        />
      </button>
    </div>
  );
}

export function MapSettingsPanel({
  open,
  isDark,
  isAuthenticated,
  prefs,
  config,
  saving,
  onClose,
  onChange,
  onVisualChange,
  onLayerChange,
  onAccessibilityChange,
  onResetDefaults,
}: MapSettingsPanelProps) {
  if (!open) return null;

  const visual = prefs.visual ?? DEFAULT_MAP_VISUAL_OPTIONS;
  const surface = isDark
    ? 'bg-slate-900/95 border-slate-700 text-slate-100'
    : 'bg-white/95 border-slate-200 text-slate-900';
  const divider = isDark ? 'border-slate-800' : 'border-slate-100';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const terrainAvailable = config?.terrain.available ?? true;
  const satelliteAvailable = config?.satellite.available ?? false;

  return (
    <aside
      data-testid="map-settings-panel"
      aria-label="3D Map Explorer settings"
      className={`absolute right-3 sm:right-[108px] top-16 sm:top-4 bottom-20 sm:bottom-16 z-30 w-[calc(100%-1.5rem)] max-w-xs rounded-2xl border shadow-2xl backdrop-blur-xl flex flex-col overflow-hidden ${surface}`}
    >
      <div className={`px-4 py-3 border-b flex items-center justify-between ${divider}`}>
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-[#007AFF]" />
          <h2 className="text-sm font-semibold">Map Settings</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close settings panel"
          className={`p-1 rounded-lg cursor-pointer ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {/* Map Appearance */}
        <section className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#007AFF]">
            <Layers className="w-3.5 h-3.5" />
            Map Appearance
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {FREE_MAP_STYLES.map((st) => {
              const active = prefs.styleId === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onChange({ styleId: st.id })}
                  className={`px-2 py-2 rounded-xl border text-xs font-medium text-left flex items-center gap-2 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#007AFF] border-[#007AFF] text-white'
                      : isDark
                      ? 'border-slate-700 hover:bg-slate-800 text-slate-200'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-5 h-5 rounded-md overflow-hidden shrink-0 grid grid-cols-2 grid-rows-2 border ${
                      active ? 'border-white/50' : isDark ? 'border-slate-600' : 'border-slate-300'
                    }`}
                  >
                    <span style={{ backgroundColor: st.swatch.land }} />
                    <span style={{ backgroundColor: st.swatch.water }} />
                    <span style={{ backgroundColor: st.swatch.park }} />
                    <span style={{ backgroundColor: st.swatch.accent }} />
                  </span>
                  <span className="truncate">{st.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3D Geometry & Terrain */}
        <section className={`pt-3 border-t space-y-1.5 ${divider}`}>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#007AFF] mb-1">
            <Building2 className="w-3.5 h-3.5" />
            3D Geometry &amp; Terrain
          </div>
          <ToggleRow
            label="3D Buildings"
            description="OpenStreetMap footprints & heights"
            checked={prefs.buildingsEnabled}
            isDark={isDark}
            onToggle={(v) => onChange({ buildingsEnabled: v })}
          />
          <ToggleRow
            label="3D Elevation Terrain"
            description={
              terrainAvailable
                ? 'Open AWS Terrarium DEM + hillshade'
                : 'Terrain source unavailable'
            }
            badge="Free DEM"
            checked={prefs.terrainEnabled && terrainAvailable}
            disabled={!terrainAvailable}
            isDark={isDark}
            onToggle={(v) => onChange({ terrainEnabled: v })}
          />
          {terrainAvailable && prefs.terrainEnabled && onVisualChange && (
            <div className="pt-1 pb-1.5">
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="font-medium">Terrain Intensity</span>
                <span className={`font-mono tabular-nums ${muted}`}>
                  {visual.terrainExaggeration.toFixed(2)}×
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.5}
                step={0.05}
                value={visual.terrainExaggeration}
                aria-label="Terrain elevation exaggeration"
                onChange={(e) =>
                  onVisualChange({ terrainExaggeration: Number(e.target.value) })
                }
                className="w-full h-1.5 accent-[#007AFF] cursor-pointer"
              />
            </div>
          )}
          <ToggleRow
            label="Satellite Imagery"
            description={
              config?.satellite.reason ??
              'No free openly licensed global satellite source configured.'
            }
            badge="Unavailable"
            checked={false}
            disabled={!satelliteAvailable}
            isDark={isDark}
            onToggle={() => {}}
          />
          <div className="flex items-center gap-1.5 pt-1 text-[10px] text-slate-400">
            <Mountain className="w-3 h-3 shrink-0" />
            <span>Vector geometry — not photorealistic imagery</span>
            <Satellite className="w-3 h-3 shrink-0 ml-auto opacity-50" />
          </div>
        </section>

        {/* Atmosphere, Lighting & Performance */}
        {onVisualChange && (
          <section className={`pt-3 border-t space-y-1 ${divider}`}>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#007AFF] mb-1">
              <Sun className="w-3.5 h-3.5" />
              Atmosphere &amp; Lighting
            </div>
            <ToggleRow
              label="Atmosphere & Sky Glow"
              description="Rayleigh horizon & globe limb halo"
              checked={visual.atmosphereEnabled}
              isDark={isDark}
              onToggle={(v) => onVisualChange({ atmosphereEnabled: v })}
            />
            <ToggleRow
              label="Solar Day/Night Lighting"
              description="Subtle time-of-day directional shading"
              checked={visual.solarLightingEnabled}
              isDark={isDark}
              onToggle={(v) => onVisualChange({ solarLightingEnabled: v })}
            />
            <div className="flex items-center justify-between pt-1.5 gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                <Cpu className="w-3.5 h-3.5 text-slate-400" />
                Performance
              </span>
              <div className={`flex rounded-lg border overflow-hidden ${isDark ? 'border-slate-700' : 'border-slate-200'}`}>
                {(['auto', 'high', 'low'] as MapPerformanceMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onVisualChange({ performanceMode: mode })}
                    className={`px-2 py-1 text-[11px] font-medium capitalize cursor-pointer ${
                      visual.performanceMode === mode
                        ? 'bg-[#007AFF] text-white'
                        : isDark
                        ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        : 'bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {mode === 'low' ? 'Eco' : mode}
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Visual Clarity */}
        <section className={`pt-3 border-t space-y-1 ${divider}`}>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#007AFF] mb-1">
            <Eye className="w-3.5 h-3.5" />
            Visual Options
          </div>
          <ToggleRow
            label="Roads & Streets"
            checked={prefs.roadsEnabled}
            isDark={isDark}
            onToggle={(v) => onChange({ roadsEnabled: v })}
          />
          <ToggleRow
            label="Landmarks & Labels"
            checked={prefs.landmarksEnabled}
            isDark={isDark}
            onToggle={(v) => onChange({ landmarksEnabled: v })}
          />
          <ToggleRow
            label="Destination Markers"
            checked={prefs.markersEnabled}
            isDark={isDark}
            onToggle={(v) => onChange({ markersEnabled: v })}
          />
          <ToggleRow
            label="Follow Selected Place"
            checked={prefs.followSelected}
            isDark={isDark}
            onToggle={(v) => onChange({ followSelected: v })}
          />
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-medium">Label Density</span>
            <div className={`flex rounded-lg border overflow-hidden ${isDark ? 'border-slate-700' : 'border-slate-200'}`}>
              {(['standard', 'reduced'] as const).map((density) => (
                <button
                  key={density}
                  type="button"
                  onClick={() => onChange({ labelDensity: density })}
                  className={`px-2 py-1 text-[11px] font-medium capitalize cursor-pointer ${
                    prefs.labelDensity === density
                      ? 'bg-[#007AFF] text-white'
                      : isDark
                      ? 'bg-slate-800 text-slate-300'
                      : 'bg-white text-slate-700'
                  }`}
                >
                  {density}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Travel Layers */}
        <section className={`pt-3 border-t space-y-1 ${divider}`}>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#007AFF] mb-1">
            <Layers className="w-3.5 h-3.5" />
            Travel Layers
          </div>
          <ToggleRow
            label="Trip Itinerary Stops"
            checked={prefs.layers.itinerary}
            isDark={isDark}
            onToggle={(v) => onLayerChange('itinerary', v)}
          />
          <ToggleRow
            label="Saved Places"
            checked={prefs.layers.savedPlaces}
            isDark={isDark}
            onToggle={(v) => onLayerChange('savedPlaces', v)}
          />
          <ToggleRow
            label="Temples & Sacred Sites"
            checked={prefs.layers.temples}
            isDark={isDark}
            onToggle={(v) => onLayerChange('temples', v)}
          />
          <ToggleRow
            label="Tourist Attractions"
            checked={prefs.layers.attractions}
            isDark={isDark}
            onToggle={(v) => onLayerChange('attractions', v)}
          />
          <ToggleRow
            label="Airports"
            checked={prefs.layers.airports}
            isDark={isDark}
            onToggle={(v) => onLayerChange('airports', v)}
          />
          <ToggleRow
            label="Railway Stations"
            checked={prefs.layers.railways}
            isDark={isDark}
            onToggle={(v) => onLayerChange('railways', v)}
          />
          <ToggleRow
            label="Route Lines"
            checked={prefs.layers.routes}
            isDark={isDark}
            onToggle={(v) => onLayerChange('routes', v)}
          />
        </section>

        {/* Accessibility */}
        <section className={`pt-3 border-t space-y-1 ${divider}`}>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#007AFF] mb-1">
            <Accessibility className="w-3.5 h-3.5" />
            Accessibility
          </div>
          <ToggleRow
            label="Reduced Motion"
            description="Instant camera jumps without animation"
            checked={prefs.accessibility.reducedMotion}
            isDark={isDark}
            onToggle={(v) => onAccessibilityChange('reducedMotion', v)}
          />
          <ToggleRow
            label="High Contrast UI"
            checked={prefs.accessibility.highContrast}
            isDark={isDark}
            onToggle={(v) => onAccessibilityChange('highContrast', v)}
          />
          <ToggleRow
            label="Larger Controls"
            checked={prefs.accessibility.largerControls}
            isDark={isDark}
            onToggle={(v) => onAccessibilityChange('largerControls', v)}
          />
          <ToggleRow
            label="Keyboard Shortcuts"
            description="G globe, 2/3 mode, +/− zoom, Esc close"
            checked={prefs.accessibility.keyboardShortcuts}
            isDark={isDark}
            onToggle={(v) => onAccessibilityChange('keyboardShortcuts', v)}
          />
        </section>
      </div>

      <div className={`px-4 py-2.5 border-t flex items-center justify-between gap-2 text-[11px] ${divider}`}>
        <span className={muted}>
          {saving
            ? 'Saving...'
            : isAuthenticated
            ? 'Synced to your account'
            : 'Guest mode (browser only)'}
        </span>
        <button
          type="button"
          onClick={onResetDefaults}
          className="inline-flex items-center gap-1 font-medium text-[#007AFF] hover:underline cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          Reset
        </button>
      </div>
    </aside>
  );
}
