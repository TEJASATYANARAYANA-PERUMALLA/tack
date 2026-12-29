import React, { useEffect, useRef, useState, useImperativeHandle, forwardRef, useCallback, useMemo } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

import {
  CUSTOM_3D_BUILDINGS_LAYER_ID,
  GLOBE_INITIAL_CAMERA,
  MULTICOLOR_MAP_PALETTE,
  TERRAIN_HILLSHADE_LAYER_ID,
  applyMulticolorThemeToMap,
  build3DBuildingExtrusionLayer,
  buildItineraryRouteGeoJson,
  buildTerrainHillshadeLayer,
  clampTerrainExaggeration,
  computeFlightDurationMs,
  detectLowPowerDevice,
  detectWebGLSupport,
  extractBuildingHeightInfo,
  getCategoryColor,
  getCategoryForegroundColor,
  getCityCameraOptions,
  getFreeMapStyle,
  getGlobeBackdropConfig,
  getSkyConfigForStyle,
  getThemePalette,
  isDegenerateBounds,
  isValidCoord,
  normalizeBearing,
  prefersReducedMotion,
  resolveEffectivePerformance,
  sanitizeCameraTarget,
  sanitizeCoordinateList,
  sanitizeDurationMs,
  type BuildingHeightInfo,
  type CameraTarget,
  type FreeMapStyleId,
  type GlobeDimensionMode,
  type GlobePlace,
  type GlobePlaceCategory,
  type GlobeViewMode,
  type MapPerformanceMode,
} from '../../utils/globeExplorer';
import type { ComputedRouteDTO } from '../../utils/map3dTypes';
import { MapErrorState, MapFallback2D, MapLoadingState } from './MapStates';

// Explicitly register the bundled ESM worker so Vite dev pre-bundling and production builds both load vector tiles
if (typeof window !== 'undefined' && typeof maplibregl.setWorkerUrl === 'function') {
  maplibregl.setWorkerUrl(maplibreWorkerUrl);
}

const ROUTE_SOURCE_ID = 'tripmate-itinerary-route';
const ROUTE_LINE_LAYER_ID = 'tripmate-itinerary-route-line';
const ROUTE_LINE_CASING_ID = 'tripmate-itinerary-route-casing';

const ALT_ROUTE_SOURCE_ID = 'tripmate-alt-routes';
const ALT_ROUTE_CASING_ID = 'tripmate-alt-routes-casing';
const ALT_ROUTE_LINE_ID = 'tripmate-alt-routes-line';

const ROAD_ROUTE_SOURCE_ID = 'tripmate-road-route';
const ROAD_ROUTE_CASING_ID = 'tripmate-road-route-casing';
const ROAD_ROUTE_LINE_ID = 'tripmate-road-route-line';

const TERRAIN_SOURCE_ID = 'tripmate-terrarium-dem';
const DEFAULT_TERRARIUM_URL =
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

// Pure CSS starfield pattern for Dark Globe mode (zero external image assets)
const DARK_STARFIELD_STYLE: React.CSSProperties = {
  backgroundImage:
    'radial-gradient(1px 1px at 12% 18%, rgba(255,255,255,0.65) 50%, transparent 100%),' +
    'radial-gradient(1.2px 1.2px at 26% 72%, rgba(200,225,255,0.5) 50%, transparent 100%),' +
    'radial-gradient(1px 1px at 41% 14%, rgba(255,255,255,0.45) 50%, transparent 100%),' +
    'radial-gradient(1.5px 1.5px at 58% 86%, rgba(190,220,255,0.55) 50%, transparent 100%),' +
    'radial-gradient(1px 1px at 74% 22%, rgba(255,255,255,0.5) 50%, transparent 100%),' +
    'radial-gradient(1.2px 1.2px at 87% 64%, rgba(215,235,255,0.45) 50%, transparent 100%),' +
    'radial-gradient(1px 1px at 9% 54%, rgba(255,255,255,0.4) 50%, transparent 100%),' +
    'radial-gradient(1px 1px at 92% 31%, rgba(255,255,255,0.55) 50%, transparent 100%),' +
    'radial-gradient(1px 1px at 64% 9%, rgba(255,255,255,0.35) 50%, transparent 100%),' +
    'radial-gradient(1px 1px at 33% 91%, rgba(255,255,255,0.38) 50%, transparent 100%)',
};

export interface BuildingCoverageStats {
  totalVisibleBuildings: number;
  withMeasuredHeight: number;
  estimatedCount: number;
  measuredPct: number;
  zoom: number;
  layerActive: string | null;
}

export interface SelectedBuildingPayload {
  info: BuildingHeightInfo;
  lat: number;
  lng: number;
}

export interface TripMateGlobe3DHandle {
  flyToPlace: (place: GlobePlace, dimension?: GlobeDimensionMode) => void;
  flyToGlobe: () => void;
  fitCoordinates: (coords: Array<[number, number]>) => void;
  cancelFlight: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetNorth: () => void;
  resetCamera: () => void;
  queryBuildingStats: () => BuildingCoverageStats | null;
  retryLoad: () => void;
}

interface TripMateGlobe3DProps {
  styleId: FreeMapStyleId;
  viewMode: GlobeViewMode;
  dimensionMode: GlobeDimensionMode;
  terrainEnabled?: boolean;
  terrainExaggeration?: number;
  terrainTileUrl?: string | null;
  atmosphereEnabled?: boolean;
  solarLightingEnabled?: boolean;
  performanceMode?: MapPerformanceMode;
  buildingsEnabled?: boolean;
  roadsEnabled?: boolean;
  landmarksEnabled?: boolean;
  markersEnabled?: boolean;
  labelDensity?: 'standard' | 'reduced';
  reducedMotionOverride?: boolean;
  showRouteLines?: boolean;
  markers: GlobePlace[];
  itineraryStops: GlobePlace[];
  activeRoute?: ComputedRouteDTO | null;
  alternativeRoutes?: ComputedRouteDTO[];
  selectedPlaceId: string | null;
  activeDestination: GlobePlace | null;
  forceFallback?: boolean;
  onSelectPlace: (place: GlobePlace) => void;
  onSelectBuilding: (building: SelectedBuildingPayload) => void;
  onViewModeChange: (mode: GlobeViewMode) => void;
  onFlightChange: (isFlying: boolean) => void;
  onBearingChange: (bearing: number) => void;
  onStatsChange: (stats: BuildingCoverageStats | null) => void;
  onMapReady?: () => void;
}

const CATEGORY_ICON_PATHS: Record<GlobePlaceCategory, string> = {
  hotel: 'M3 10h18v7h-2v-3H5v3H3v-7zm2-3a2 2 0 0 1 2-2h4v5H5V7zm8-2h4a2 2 0 0 1 2 2v3h-6V5z',
  restaurant: 'M7 3v7a2 2 0 0 0 2 2v9h2v-9a2 2 0 0 0 2-2V3h-2v5H9V3H7zm9 0c-1.7 0-3 2-3 4.5V12h2v9h2V3h-1z',
  airport: 'M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z',
  railway: 'M7 3h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3l1.5 2v1h-2l-2-2.5h-5L7.5 21h-2v-1L7 18a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zm0 3v5h10V6H7zm1.5 8a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5zm7 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5z',
  bus: 'M6 3h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2v2h-2v-2H8v2H6v-2a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm0 3v5h12V6H6zm2.5 8a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zm7 0a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z',
  ferry: 'M4 17l2-6h12l2 6H4zm4-10h8v3H8V7zm2-3h4v2h-4V4zm-6 15c1.5 0 2.5-1 4-1s2.5 1 4 1 2.5-1 4-1 2.5 1 4 1v2c-1.5 0-2.5-1-4-1s-2.5 1-4 1-2.5-1-4 1-2.5 1-4 1v-2z',
  temple: 'M12 2l2.5 4h2.5v2h1v3h2v10h-5v-5h-6v5H4V11h2V8h1V6h2.5L12 2zm-2 9v3h4v-3h-4z',
  sacred: 'M12 2l2.5 4h2.5v2h1v3h2v10h-5v-5h-6v5H4V11h2V8h1V6h2.5L12 2z',
  heritage: 'M12 3L3 8v2h18V8l-9-5zm-6 9v6H4v2h16v-2h-2v-6h-2v6h-3v-6h-2v6H8v-6H6z',
  nature: 'M12 3L6 13h4l-3 6h10l-3-6h4L12 3zm-1 16h2v3h-2v-3z',
  attraction: 'M12 2l2.9 6.26L22 9.27l-5 4.87L18.2 21 12 17.77 5.8 21 7 14.14 2 9.27l7.1-1.01L12 2z',
  destination: 'M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z',
  city: 'M4 21V7l6-3v17H4zm8 0V9l8 3v9h-8zm-5-9h2v2H7v-2zm0 4h2v2H7v-2zm8-2h2v2h-2v-2z',
  itinerary_stop: 'M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7z',
  user_location: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  search_result: 'M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z',
};

function createMarkerSvg(category: GlobePlaceCategory, fgColor: string, sizePx: number): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(sizePx));
  svg.setAttribute('height', String(sizePx));
  svg.setAttribute('aria-hidden', 'true');
  svg.style.display = 'block';
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', CATEGORY_ICON_PATHS[category] ?? CATEGORY_ICON_PATHS.destination);
  path.setAttribute('fill', fgColor);
  svg.appendChild(path);
  return svg;
}

function buildMarkerElement(
  place: GlobePlace,
  isSelected: boolean,
  onClick: () => void
): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('aria-label', place.stopNumber ? `Stop ${place.stopNumber}: ${place.name}` : place.name);
  btn.className =
    'group relative flex items-center justify-center rounded-full border-2 border-white shadow-md transition-transform duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF] cursor-pointer';

  const bgColor = getCategoryColor(place.category, isSelected);
  const fgColor = getCategoryForegroundColor(place.category, isSelected);
  const size = place.stopNumber ? 30 : isSelected ? 30 : 24;
  btn.style.width = `${size}px`;
  btn.style.height = `${size}px`;
  btn.style.backgroundColor = bgColor;
  btn.style.color = fgColor;
  btn.style.transform = isSelected ? 'scale(1.18)' : 'scale(1)';
  btn.style.zIndex = isSelected ? '40' : place.stopNumber ? '30' : place.category === 'city' ? '15' : '20';
  btn.style.boxShadow = isSelected
    ? '0 0 0 4px rgba(255, 55, 95, 0.28), 0 8px 20px rgba(15, 23, 42, 0.36)'
    : '0 3px 10px rgba(15, 23, 42, 0.28)';

  if (place.stopNumber) {
    btn.style.fontSize = '12px';
    btn.style.fontWeight = '700';
    btn.textContent = String(place.stopNumber);
  } else {
    btn.appendChild(createMarkerSvg(place.category, fgColor, isSelected ? 15 : 13));
  }

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });

  btn.title = place.subtitle ? `${place.name} — ${place.subtitle}` : place.name;
  return btn;
}

function getCurrentLocalHour(): number {
  const now = new Date();
  return now.getHours() + now.getMinutes() / 60;
}

export const TripMateGlobe3D = forwardRef<TripMateGlobe3DHandle, TripMateGlobe3DProps>(
  function TripMateGlobe3D(
    {
      styleId,
      viewMode,
      dimensionMode,
      terrainEnabled = true,
      terrainExaggeration = 1.35,
      terrainTileUrl = DEFAULT_TERRARIUM_URL,
      atmosphereEnabled = true,
      solarLightingEnabled = true,
      performanceMode = 'auto',
      buildingsEnabled = true,
      roadsEnabled = true,
      landmarksEnabled = true,
      markersEnabled = true,
      labelDensity = 'standard',
      reducedMotionOverride = false,
      showRouteLines = true,
      markers,
      itineraryStops,
      activeRoute = null,
      alternativeRoutes = [],
      selectedPlaceId,
      activeDestination,
      forceFallback = false,
      onSelectPlace,
      onSelectBuilding,
      onViewModeChange,
      onFlightChange,
      onBearingChange,
      onStatsChange,
      onMapReady,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<maplibregl.Map | null>(null);
    const markerRefs = useRef<maplibregl.Marker[]>([]);
    const currentStyleRef = useRef<FreeMapStyleId>(styleId);
    const dimensionRef = useRef<GlobeDimensionMode>(dimensionMode);
    const buildingsEnabledRef = useRef<boolean>(buildingsEnabled);
    const terrainEnabledRef = useRef<boolean>(terrainEnabled);
    const terrainExaggerationRef = useRef<number>(terrainExaggeration);
    const terrainUrlRef = useRef<string | null>(terrainTileUrl);
    const atmosphereEnabledRef = useRef<boolean>(atmosphereEnabled);
    const solarLightingRef = useRef<boolean>(solarLightingEnabled);
    const roadsEnabledRef = useRef<boolean>(roadsEnabled);
    const landmarksEnabledRef = useRef<boolean>(landmarksEnabled);
    const labelDensityRef = useRef<'standard' | 'reduced'>(labelDensity);
    const showRouteLinesRef = useRef<boolean>(showRouteLines);
    const reducedMotionRef = useRef<boolean>(reducedMotionOverride);
    const itineraryRef = useRef<GlobePlace[]>(itineraryStops);
    const activeRouteRef = useRef<ComputedRouteDTO | null>(activeRoute);
    const altRoutesRef = useRef<ComputedRouteDTO[]>(alternativeRoutes);
    const isDarkStyleRef = useRef<boolean>(getFreeMapStyle(styleId).theme === 'dark');
    const lastCameraTargetRef = useRef<GlobePlace | null>(activeDestination);
    const flightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const autoRotateStopRef = useRef<boolean>(false);
    const autoRotateRafRef = useRef<number | null>(null);

    const onSelectPlaceRef = useRef(onSelectPlace);
    const onSelectBuildingRef = useRef(onSelectBuilding);
    const onViewModeChangeRef = useRef(onViewModeChange);
    const onFlightChangeRef = useRef(onFlightChange);
    const onBearingChangeRef = useRef(onBearingChange);
    const onStatsChangeRef = useRef(onStatsChange);
    const onMapReadyRef = useRef(onMapReady);

    const [webglSupported, setWebglSupported] = useState<boolean>(() => detectWebGLSupport());
    const [contextLost, setContextLost] = useState(false);
    const [tileError, setTileError] = useState<string | null>(null);
    const [loadingStyle, setLoadingStyle] = useState(true);
    const [retrySeed, setRetrySeed] = useState(0);

    const isLowPowerDetected = useMemo(() => detectLowPowerDevice(), []);
    const effectivePerformance = useMemo(
      () => resolveEffectivePerformance(performanceMode, isLowPowerDetected),
      [performanceMode, isLowPowerDetected]
    );
    const effectivePerfRef = useRef<'high' | 'low'>(effectivePerformance);

    const shouldReduceMotion = useCallback(
      () => reducedMotionRef.current || prefersReducedMotion(),
      []
    );

    const stopAmbientRotation = useCallback(() => {
      autoRotateStopRef.current = true;
      if (autoRotateRafRef.current !== null) {
        cancelAnimationFrame(autoRotateRafRef.current);
        autoRotateRafRef.current = null;
      }
    }, []);

    useEffect(() => {
      onSelectPlaceRef.current = onSelectPlace;
      onSelectBuildingRef.current = onSelectBuilding;
      onViewModeChangeRef.current = onViewModeChange;
      onFlightChangeRef.current = onFlightChange;
      onBearingChangeRef.current = onBearingChange;
      onStatsChangeRef.current = onStatsChange;
      onMapReadyRef.current = onMapReady;
      dimensionRef.current = dimensionMode;
      buildingsEnabledRef.current = buildingsEnabled;
      terrainEnabledRef.current = terrainEnabled;
      terrainExaggerationRef.current = terrainExaggeration;
      terrainUrlRef.current = terrainTileUrl;
      atmosphereEnabledRef.current = atmosphereEnabled;
      solarLightingRef.current = solarLightingEnabled;
      effectivePerfRef.current = effectivePerformance;
      roadsEnabledRef.current = roadsEnabled;
      landmarksEnabledRef.current = landmarksEnabled;
      labelDensityRef.current = labelDensity;
      showRouteLinesRef.current = showRouteLines;
      reducedMotionRef.current = reducedMotionOverride;
      itineraryRef.current = itineraryStops;
      activeRouteRef.current = activeRoute;
      altRoutesRef.current = alternativeRoutes;
      lastCameraTargetRef.current = activeDestination;
    }, [
      onSelectPlace,
      onSelectBuilding,
      onViewModeChange,
      onFlightChange,
      onBearingChange,
      onStatsChange,
      onMapReady,
      dimensionMode,
      buildingsEnabled,
      terrainEnabled,
      terrainExaggeration,
      terrainTileUrl,
      atmosphereEnabled,
      solarLightingEnabled,
      effectivePerformance,
      roadsEnabled,
      landmarksEnabled,
      labelDensity,
      showRouteLines,
      reducedMotionOverride,
      itineraryStops,
      activeRoute,
      alternativeRoutes,
      activeDestination,
    ]);

    const clearFlightTimer = useCallback(() => {
      if (flightTimerRef.current) {
        clearTimeout(flightTimerRef.current);
        flightTimerRef.current = null;
      }
    }, []);

    const isMapReadyForCamera = useCallback((map: maplibregl.Map): boolean => {
      try {
        const container = map.getContainer();
        const canvas = map.getCanvas();
        return (
          container.clientWidth > 0 &&
          container.clientHeight > 0 &&
          canvas.width > 0 &&
          canvas.height > 0
        );
      } catch {
        return false;
      }
    }, []);

    const safeStop = useCallback((map: maplibregl.Map) => {
      try {
        map.stop();
      } catch {
        // Ignore stop errors if map is tearing down
      }
    }, []);

    const ensureFiniteCamera = useCallback((map: maplibregl.Map): CameraTarget => {
      try {
        const center = map.getCenter();
        const zoom = map.getZoom();
        const pitch = map.getPitch();
        const bearing = map.getBearing();
        const valid =
          center &&
          isValidCoord(center.lat, center.lng) &&
          Number.isFinite(zoom) &&
          Number.isFinite(pitch) &&
          Number.isFinite(bearing);
        if (valid) {
          return sanitizeCameraTarget({
            center: [center.lng, center.lat],
            zoom,
            pitch,
            bearing,
          });
        }
      } catch {
        // Fall through to recovery snap
      }
      try {
        map.jumpTo(GLOBE_INITIAL_CAMERA);
      } catch {
        // Ignore if map is disposed
      }
      return GLOBE_INITIAL_CAMERA;
    }, []);

    const safeJumpTo = useCallback(
      (map: maplibregl.Map, target: Partial<CameraTarget>) => {
        const fallback = ensureFiniteCamera(map);
        const safe = sanitizeCameraTarget(target, fallback);
        safeStop(map);
        try {
          map.jumpTo(safe);
        } catch {
          // Ignore jump errors during unmount
        }
      },
      [ensureFiniteCamera, safeStop]
    );

    const safeEaseTo = useCallback(
      (
        map: maplibregl.Map,
        target: Partial<CameraTarget>,
        options: { duration?: number; essential?: boolean } = {}
      ) => {
        const current = ensureFiniteCamera(map);
        const safe = sanitizeCameraTarget(target, current);
        const duration = sanitizeDurationMs(options.duration, shouldReduceMotion() ? 0 : 520);
        if (duration === 0 || !isMapReadyForCamera(map)) {
          safeJumpTo(map, safe);
          return;
        }
        safeStop(map);
        try {
          map.easeTo({
            center: safe.center,
            zoom: safe.zoom,
            pitch: safe.pitch,
            bearing: safe.bearing,
            duration,
            essential: options.essential ?? true,
            easing: (t) => 1 - Math.pow(1 - t, 3),
          });
        } catch {
          safeJumpTo(map, safe);
        }
      },
      [ensureFiniteCamera, isMapReadyForCamera, safeJumpTo, safeStop, shouldReduceMotion]
    );

    const safeFlyTo = useCallback(
      (
        map: maplibregl.Map,
        target: Partial<CameraTarget>,
        options: { duration?: number; maxDuration?: number; curve?: number; essential?: boolean } = {}
      ) => {
        stopAmbientRotation();
        const current = ensureFiniteCamera(map);
        const safe = sanitizeCameraTarget(target, current);
        const reduced = shouldReduceMotion();
        const duration =
          options.duration !== undefined
            ? sanitizeDurationMs(reduced ? 0 : options.duration, 1000)
            : computeFlightDurationMs(
                { lat: current.center[1], lng: current.center[0] },
                { lat: safe.center[1], lng: safe.center[0] },
                reduced,
                options.maxDuration ?? 2400
              );

        if (duration === 0 || !isMapReadyForCamera(map)) {
          safeJumpTo(map, safe);
          return 0;
        }

        safeStop(map);
        try {
          map.flyTo({
            center: safe.center,
            zoom: safe.zoom,
            pitch: safe.pitch,
            bearing: safe.bearing,
            duration,
            curve: typeof options.curve === 'number' && Number.isFinite(options.curve) ? options.curve : 1.38,
            essential: options.essential ?? true,
          });
          return duration;
        } catch {
          safeEaseTo(map, safe, { duration: Math.min(duration, 900), essential: options.essential ?? true });
          return Math.min(duration, 900);
        }
      },
      [ensureFiniteCamera, isMapReadyForCamera, safeEaseTo, safeJumpTo, safeStop, shouldReduceMotion, stopAmbientRotation]
    );

    const syncProjectionAndSky = useCallback(
      (map: maplibregl.Map, sId: FreeMapStyleId, atmoEnabled: boolean) => {
        try {
          map.setProjection({ type: 'globe' });
        } catch {
          // Style may still be initializing
        }
        try {
          map.setSky(getSkyConfigForStyle(sId, atmoEnabled));
        } catch {
          // Optional on older GPUs
        }
      },
      []
    );

    const syncTerrainLayer = useCallback(
      (
        map: maplibregl.Map,
        sId: FreeMapStyleId,
        enabled: boolean,
        exaggeration: number,
        tileUrl: string | null
      ) => {
        if (!map.getStyle()) return;
        const url = tileUrl || DEFAULT_TERRARIUM_URL;
        const safeExag = clampTerrainExaggeration(exaggeration);
        try {
          if (enabled) {
            if (!map.getSource(TERRAIN_SOURCE_ID)) {
              map.addSource(TERRAIN_SOURCE_ID, {
                type: 'raster-dem',
                tiles: [url],
                tileSize: 256,
                maxzoom: 15,
                encoding: 'terrarium',
                attribution: 'Terrain: Mapzen / AWS Open Data Terrarium',
              });
            }
            const scaledExag =
              effectivePerfRef.current === 'low' ? Math.min(safeExag, 1.15) : safeExag;
            map.setTerrain({ source: TERRAIN_SOURCE_ID, exaggeration: scaledExag });

            // Add genuine raster-DEM hillshade layer right underneath roads/buildings/labels
            if (!map.getLayer(TERRAIN_HILLSHADE_LAYER_ID)) {
              const beforeLayer = map
                .getStyle()
                ?.layers?.find(
                  (l: maplibregl.LayerSpecification) =>
                    l.type === 'line' ||
                    l.type === 'fill-extrusion' ||
                    l.type === 'symbol' ||
                    l.id === 'building'
                )?.id;
              map.addLayer(
                buildTerrainHillshadeLayer(sId, TERRAIN_SOURCE_ID, scaledExag),
                beforeLayer
              );
            } else {
              const t = getThemePalette(sId).terrain;
              const hsIntensity = Math.min(0.65, Math.max(0.18, 0.22 + scaledExag * 0.16));
              map.setLayoutProperty(TERRAIN_HILLSHADE_LAYER_ID, 'visibility', 'visible');
              map.setPaintProperty(TERRAIN_HILLSHADE_LAYER_ID, 'hillshade-highlight-color', t.hillHighlight);
              map.setPaintProperty(TERRAIN_HILLSHADE_LAYER_ID, 'hillshade-shadow-color', t.hillShadow);
              map.setPaintProperty(TERRAIN_HILLSHADE_LAYER_ID, 'hillshade-accent-color', t.hillAccent);
              map.setPaintProperty(
                TERRAIN_HILLSHADE_LAYER_ID,
                'hillshade-exaggeration',
                Number(hsIntensity.toFixed(2))
              );
            }
          } else {
            map.setTerrain(null);
            if (map.getLayer(TERRAIN_HILLSHADE_LAYER_ID)) {
              map.setLayoutProperty(TERRAIN_HILLSHADE_LAYER_ID, 'visibility', 'none');
            }
          }
        } catch {
          // Graceful no-op on WebGL contexts without float texture support
        }
      },
      []
    );

    const sync3DBuildingsLayer = useCallback(
      (map: maplibregl.Map, sId: FreeMapStyleId, dim: GlobeDimensionMode, enabled: boolean) => {
        if (!map.getStyle()) return;
        const palette = getThemePalette(sId);
        const visible = dim === '3d' && enabled;

        if (map.getLayer('building-top')) {
          try {
            map.setLayoutProperty('building-top', 'visibility', visible ? 'none' : 'visible');
          } catch {
            // ignore
          }
        }

        if (map.getLayer('building-3d')) {
          try {
            map.setLayoutProperty('building-3d', 'visibility', visible ? 'visible' : 'none');
            map.setPaintProperty('building-3d', 'fill-extrusion-opacity', [
              'interpolate',
              ['linear'],
              ['zoom'],
              13,
              0,
              14,
              palette.buildings.opacity,
            ]);
          } catch {
            // ignore transient layer errors
          }
          if (map.getLayer(CUSTOM_3D_BUILDINGS_LAYER_ID)) {
            map.removeLayer(CUSTOM_3D_BUILDINGS_LAYER_ID);
          }
          return;
        }

        const sources = map.getStyle()?.sources ?? {};
        const vectorSourceId = sources.openmaptiles
          ? 'openmaptiles'
          : Object.keys(sources).find((k) => sources[k]?.type === 'vector');
        if (!vectorSourceId) return;

        if (!map.getLayer(CUSTOM_3D_BUILDINGS_LAYER_ID)) {
          try {
            const labelLayer = map
              .getStyle()
              ?.layers?.find(
                (l: maplibregl.LayerSpecification) =>
                  l.type === 'symbol' && l.layout && 'text-field' in l.layout
              )?.id;
            map.addLayer(build3DBuildingExtrusionLayer(sId, vectorSourceId), labelLayer);
          } catch {
            // Source might not carry building layer
          }
        }
        if (map.getLayer(CUSTOM_3D_BUILDINGS_LAYER_ID)) {
          try {
            map.setLayoutProperty(
              CUSTOM_3D_BUILDINGS_LAYER_ID,
              'visibility',
              visible ? 'visible' : 'none'
            );
          } catch {
            // ignore
          }
        }
      },
      []
    );

    const syncVisualLayerVisibility = useCallback(
      (
        map: maplibregl.Map,
        showRoads: boolean,
        showLandmarks: boolean,
        density: 'standard' | 'reduced'
      ) => {
        if (!map.getStyle()) return;
        const layers = map.getStyle()?.layers ?? [];
        for (const layer of layers) {
          if (layer.id.startsWith('tripmate-')) continue;
          try {
            if (layer.type === 'line' && /road|highway|street|bridge|tunnel|motorway|path/i.test(layer.id)) {
              map.setLayoutProperty(layer.id, 'visibility', showRoads ? 'visible' : 'none');
            } else if (layer.type === 'symbol') {
              if (!showLandmarks) {
                map.setLayoutProperty(layer.id, 'visibility', 'none');
              } else if (density === 'reduced' && /poi|road|house|number|transit/i.test(layer.id)) {
                map.setLayoutProperty(layer.id, 'visibility', 'none');
              } else {
                map.setLayoutProperty(layer.id, 'visibility', 'visible');
              }
            }
          } catch {
            // Ignore immutable style layers
          }
        }
      },
      []
    );

    const syncItineraryRouteLayer = useCallback(
      (map: maplibregl.Map, stops: GlobePlace[], isDark: boolean, visible: boolean) => {
        if (!map.getStyle()) return;
        const route = buildItineraryRouteGeoJson(visible ? stops : []);
        const existing = map.getSource(ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;

        if (existing) {
          existing.setData(route.lineGeoJson);
        } else {
          map.addSource(ROUTE_SOURCE_ID, { type: 'geojson', data: route.lineGeoJson });
        }

        const casingColor = isDark ? 'rgba(6, 12, 24, 0.9)' : 'rgba(255, 255, 255, 0.94)';
        if (!map.getLayer(ROUTE_LINE_CASING_ID)) {
          map.addLayer({
            id: ROUTE_LINE_CASING_ID,
            type: 'line',
            source: ROUTE_SOURCE_ID,
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: {
              'line-color': casingColor,
              'line-width': 6.5,
              'line-opacity': 0.9,
            },
          });
        } else {
          map.setPaintProperty(ROUTE_LINE_CASING_ID, 'line-color', casingColor);
        }

        if (!map.getLayer(ROUTE_LINE_LAYER_ID)) {
          map.addLayer({
            id: ROUTE_LINE_LAYER_ID,
            type: 'line',
            source: ROUTE_SOURCE_ID,
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: {
              'line-color': MULTICOLOR_MAP_PALETTE.roads.itineraryLine,
              'line-width': 3.5,
              'line-dasharray': [2, 1.5],
              'line-opacity': 0.96,
            },
          });
        } else {
          map.setPaintProperty(
            ROUTE_LINE_LAYER_ID,
            'line-color',
            MULTICOLOR_MAP_PALETTE.roads.itineraryLine
          );
        }
      },
      []
    );

    const syncRoadRouteLayer = useCallback(
      (
        map: maplibregl.Map,
        route: ComputedRouteDTO | null,
        altRoutes: ComputedRouteDTO[],
        isDark: boolean,
        visible: boolean
      ) => {
        if (!map.getStyle()) return;

        // 1. Alternative routes underneath in warm amber (#FF9F0A)
        const altFc = {
          type: 'FeatureCollection' as const,
          features: visible
            ? altRoutes
                .filter((r) => r.geometry?.coordinates?.length >= 2)
                .map((r) => ({
                  type: 'Feature' as const,
                  properties: { isRoadRouted: r.isRoadRouted },
                  geometry: r.geometry,
                }))
            : [],
        };
        const existingAlt = map.getSource(ALT_ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
        if (existingAlt) {
          existingAlt.setData(altFc);
        } else {
          map.addSource(ALT_ROUTE_SOURCE_ID, { type: 'geojson', data: altFc });
        }
        const casingColor = isDark ? 'rgba(6, 12, 24, 0.88)' : 'rgba(255, 255, 255, 0.92)';
        if (!map.getLayer(ALT_ROUTE_CASING_ID)) {
          map.addLayer({
            id: ALT_ROUTE_CASING_ID,
            type: 'line',
            source: ALT_ROUTE_SOURCE_ID,
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: {
              'line-color': casingColor,
              'line-width': 7.5,
              'line-opacity': 0.85,
            },
          });
        } else {
          map.setPaintProperty(ALT_ROUTE_CASING_ID, 'line-color', casingColor);
        }
        if (!map.getLayer(ALT_ROUTE_LINE_ID)) {
          map.addLayer({
            id: ALT_ROUTE_LINE_ID,
            type: 'line',
            source: ALT_ROUTE_SOURCE_ID,
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: {
              'line-color': MULTICOLOR_MAP_PALETTE.roads.alternativeRoute,
              'line-width': 4,
              'line-opacity': 0.92,
            },
          });
        } else {
          map.setPaintProperty(
            ALT_ROUTE_LINE_ID,
            'line-color',
            MULTICOLOR_MAP_PALETTE.roads.alternativeRoute
          );
        }

        // 2. Primary selected route on top in navigation blue (#0A84FF)
        const fc =
          visible && route && route.geometry?.coordinates?.length >= 2
            ? {
                type: 'FeatureCollection' as const,
                features: [
                  {
                    type: 'Feature' as const,
                    properties: { isRoadRouted: route.isRoadRouted },
                    geometry: route.geometry,
                  },
                ],
              }
            : { type: 'FeatureCollection' as const, features: [] };

        const existing = map.getSource(ROAD_ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
        if (existing) {
          existing.setData(fc);
        } else {
          map.addSource(ROAD_ROUTE_SOURCE_ID, { type: 'geojson', data: fc });
        }

        const lineColor = route?.isRoadRouted
          ? MULTICOLOR_MAP_PALETTE.roads.selectedRoute
          : MULTICOLOR_MAP_PALETTE.roads.alternativeRoute;

        const primaryCasing = isDark ? 'rgba(6, 12, 24, 0.95)' : 'rgba(255, 255, 255, 0.96)';
        if (!map.getLayer(ROAD_ROUTE_CASING_ID)) {
          map.addLayer({
            id: ROAD_ROUTE_CASING_ID,
            type: 'line',
            source: ROAD_ROUTE_SOURCE_ID,
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: {
              'line-color': primaryCasing,
              'line-width': 9,
              'line-opacity': 0.95,
            },
          });
        } else {
          map.setPaintProperty(ROAD_ROUTE_CASING_ID, 'line-color', primaryCasing);
        }
        if (!map.getLayer(ROAD_ROUTE_LINE_ID)) {
          map.addLayer({
            id: ROAD_ROUTE_LINE_ID,
            type: 'line',
            source: ROAD_ROUTE_SOURCE_ID,
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: {
              'line-color': lineColor,
              'line-width': 5,
              'line-opacity': 0.98,
            },
          });
        } else {
          map.setPaintProperty(ROAD_ROUTE_LINE_ID, 'line-color', lineColor);
          map.setPaintProperty(
            ROAD_ROUTE_LINE_ID,
            'line-dasharray',
            route?.isRoadRouted ? [1] : [2, 2]
          );
        }
      },
      []
    );

    const computeBuildingStats = useCallback((map: maplibregl.Map): BuildingCoverageStats => {
      const candidates = ['building-3d', CUSTOM_3D_BUILDINGS_LAYER_ID, 'building'].filter((id) =>
        Boolean(map.getLayer(id))
      );
      const zoom = Number(map.getZoom().toFixed(2));
      if (candidates.length === 0) {
        return {
          totalVisibleBuildings: 0,
          withMeasuredHeight: 0,
          estimatedCount: 0,
          measuredPct: 0,
          zoom,
          layerActive: null,
        };
      }
      let features: maplibregl.MapGeoJSONFeature[] = [];
      let layerActive: string | null = null;
      for (const layerId of candidates) {
        try {
          const hits = map.queryRenderedFeatures({ layers: [layerId] });
          if (hits.length > 0) {
            features = hits;
            layerActive = layerId;
            break;
          }
        } catch {
          // continue checking fallback layer
        }
      }
      const seen = new Set<string>();
      let total = 0;
      let measured = 0;
      for (const f of features) {
        const key = String(f.id ?? JSON.stringify(f.properties ?? {}).slice(0, 80));
        if (seen.has(key)) continue;
        seen.add(key);
        total += 1;
        const info = extractBuildingHeightInfo(f.properties as Record<string, unknown>);
        if (info.hasMeasuredHeight) measured += 1;
      }
      return {
        totalVisibleBuildings: total,
        withMeasuredHeight: measured,
        estimatedCount: Math.max(0, total - measured),
        measuredPct: total > 0 ? Math.round((measured / total) * 100) : 0,
        zoom,
        layerActive,
      };
    }, []);

    // Initialize MapLibre GL JS exactly once (or on explicit retry after fatal error)
    useEffect(() => {
      if (forceFallback || !webglSupported || !containerRef.current) return;

      let disposed = false;
      autoRotateStopRef.current = false;
      const initialStyle = getFreeMapStyle(currentStyleRef.current);
      setLoadingStyle(true);
      setTileError(null);
      setContextLost(false);

      const isLow = effectivePerfRef.current === 'low';
      let map: maplibregl.Map;
      try {
        map = new maplibregl.Map({
          container: containerRef.current,
          style: initialStyle.url,
          center: GLOBE_INITIAL_CAMERA.center,
          zoom: GLOBE_INITIAL_CAMERA.zoom,
          pitch: GLOBE_INITIAL_CAMERA.pitch,
          bearing: GLOBE_INITIAL_CAMERA.bearing,
          minZoom: 0.9,
          maxZoom: 19,
          maxPitch: 75,
          attributionControl: false,
          fadeDuration: isLow ? 100 : 220,
          maxTileCacheSize: isLow ? 64 : 180,
          renderWorldCopies: true,
        });
      } catch {
        setWebglSupported(false);
        return;
      }

      mapRef.current = map;
      map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');

      const canvas = map.getCanvas();
      const handleContextLost = (e: Event) => {
        e.preventDefault();
        stopAmbientRotation();
        setContextLost(true);
      };
      const handleContextRestored = () => {
        setContextLost(false);
      };
      const handleUserInteract = () => {
        stopAmbientRotation();
      };
      canvas.addEventListener('webglcontextlost', handleContextLost, false);
      canvas.addEventListener('webglcontextrestored', handleContextRestored, false);
      canvas.addEventListener('pointerdown', handleUserInteract, { passive: true });
      canvas.addEventListener('wheel', handleUserInteract, { passive: true });
      canvas.addEventListener('touchstart', handleUserInteract, { passive: true });

      const startAmbientDriftIfAllowed = () => {
        if (
          disposed ||
          autoRotateStopRef.current ||
          shouldReduceMotion() ||
          effectivePerfRef.current === 'low'
        ) {
          return;
        }
        let lastTs = performance.now();
        const step = (ts: number) => {
          if (disposed || autoRotateStopRef.current || !mapRef.current) return;
          const dt = Math.min(80, ts - lastTs);
          lastTs = ts;
          if (!document.hidden && !map.isMoving()) {
            const z = map.getZoom();
            if (Number.isFinite(z) && z <= 3.1) {
              const c = map.getCenter();
              if (c && isValidCoord(c.lat, c.lng)) {
                const nextLng = ((c.lng + dt * 0.0018 + 180) % 360) - 180;
                try {
                  map.setCenter([nextLng, c.lat]);
                } catch {
                  // Ignore if style busy
                }
              }
            } else {
              stopAmbientRotation();
              return;
            }
          }
          autoRotateRafRef.current = requestAnimationFrame(step);
        };
        autoRotateRafRef.current = requestAnimationFrame(step);
      };

      const onStyleLoad = () => {
        if (disposed) return;
        setLoadingStyle(false);
        syncProjectionAndSky(map, currentStyleRef.current, atmosphereEnabledRef.current);
        sync3DBuildingsLayer(
          map,
          currentStyleRef.current,
          dimensionRef.current,
          buildingsEnabledRef.current
        );
        syncTerrainLayer(
          map,
          currentStyleRef.current,
          terrainEnabledRef.current,
          terrainExaggerationRef.current,
          terrainUrlRef.current
        );
        applyMulticolorThemeToMap(map, currentStyleRef.current, {
          solarLightingEnabled: solarLightingRef.current,
          hourOfDay: getCurrentLocalHour(),
        });
        syncVisualLayerVisibility(
          map,
          roadsEnabledRef.current,
          landmarksEnabledRef.current,
          labelDensityRef.current
        );
        syncItineraryRouteLayer(
          map,
          itineraryRef.current,
          isDarkStyleRef.current,
          showRouteLinesRef.current
        );
        syncRoadRouteLayer(
          map,
          activeRouteRef.current,
          altRoutesRef.current,
          isDarkStyleRef.current,
          showRouteLinesRef.current
        );
        onStatsChangeRef.current(computeBuildingStats(map));
        onMapReadyRef.current?.();
        startAmbientDriftIfAllowed();
      };

      map.on('style.load', onStyleLoad);
      map.on('load', onStyleLoad);
      map.on('rotate', () => {
        if (disposed) return;
        const b = map.getBearing();
        if (Number.isFinite(b)) onBearingChangeRef.current(Math.round(normalizeBearing(b)));
      });
      map.on('moveend', () => {
        if (disposed) return;
        clearFlightTimer();
        onFlightChangeRef.current(false);
        const b = map.getBearing();
        if (Number.isFinite(b)) onBearingChangeRef.current(Math.round(normalizeBearing(b)));
        const z = map.getZoom();
        if (Number.isFinite(z)) onViewModeChangeRef.current(z >= 9 ? 'city' : 'globe');
        onStatsChangeRef.current(computeBuildingStats(map));
      });
      map.on('idle', () => {
        if (!disposed) onStatsChangeRef.current(computeBuildingStats(map));
      });
      map.on('click', (e: maplibregl.MapMouseEvent) => {
        if (disposed) return;
        stopAmbientRotation();
        if (!e.lngLat || !isValidCoord(e.lngLat.lat, e.lngLat.lng)) return;
        const candidates = ['building-3d', CUSTOM_3D_BUILDINGS_LAYER_ID, 'building'].filter((id) =>
          Boolean(map.getLayer(id))
        );
        if (candidates.length === 0) return;
        const hits = map.queryRenderedFeatures(e.point, { layers: candidates });
        if (hits.length > 0) {
          const props = (hits[0].properties ?? {}) as Record<string, unknown>;
          const info = extractBuildingHeightInfo(props);
          onSelectBuildingRef.current({ info, lat: e.lngLat.lat, lng: e.lngLat.lng });
        }
      });
      map.on('error', (evt: maplibregl.ErrorEvent) => {
        if (disposed) return;
        const status = (evt as { error?: { status?: number } })?.error?.status;
        const message = (evt as { error?: { message?: string } })?.error?.message ?? '';
        if (/abort/i.test(message)) return;
        if (
          status === 0 ||
          (typeof status === 'number' && status >= 400) ||
          /failed to fetch|network|tile|style/i.test(message)
        ) {
          setTileError(
            'Some free OpenFreeMap vector tiles could not be reached. Check your connection or retry.'
          );
        }
      });

      const resizeObserver =
        typeof ResizeObserver !== 'undefined' && containerRef.current
          ? new ResizeObserver(() => {
              if (!disposed) map.resize();
            })
          : null;
      if (resizeObserver && containerRef.current) {
        resizeObserver.observe(containerRef.current);
      }

      return () => {
        disposed = true;
        stopAmbientRotation();
        clearFlightTimer();
        resizeObserver?.disconnect();
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        canvas.removeEventListener('webglcontextrestored', handleContextRestored);
        canvas.removeEventListener('pointerdown', handleUserInteract);
        canvas.removeEventListener('wheel', handleUserInteract);
        canvas.removeEventListener('touchstart', handleUserInteract);
        for (const m of markerRefs.current) m.remove();
        markerRefs.current = [];
        map.remove();
        mapRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [forceFallback, webglSupported, retrySeed]);

    useEffect(() => {
      const map = mapRef.current;
      if (!map || currentStyleRef.current === styleId) return;
      currentStyleRef.current = styleId;
      isDarkStyleRef.current = getFreeMapStyle(styleId).theme === 'dark';
      clearFlightTimer();
      onFlightChangeRef.current(false);
      safeStop(map);
      setLoadingStyle(true);
      setTileError(null);
      map.setStyle(getFreeMapStyle(styleId).url, { diff: false });
    }, [styleId, clearFlightTimer, safeStop]);

    useEffect(() => {
      const map = mapRef.current;
      if (!map || !map.getStyle()) return;
      syncProjectionAndSky(map, currentStyleRef.current, atmosphereEnabled);
    }, [atmosphereEnabled, syncProjectionAndSky]);

    useEffect(() => {
      const map = mapRef.current;
      if (!map || !map.getStyle()) return;
      applyMulticolorThemeToMap(map, currentStyleRef.current, {
        solarLightingEnabled,
        hourOfDay: getCurrentLocalHour(),
      });
    }, [solarLightingEnabled]);

    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;
      syncTerrainLayer(
        map,
        currentStyleRef.current,
        terrainEnabled,
        terrainExaggeration,
        terrainTileUrl
      );
    }, [terrainEnabled, terrainExaggeration, terrainTileUrl, effectivePerformance, syncTerrainLayer]);

    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;
      sync3DBuildingsLayer(map, currentStyleRef.current, dimensionMode, buildingsEnabled);
      const currentZoom = map.getZoom();
      if (Number.isFinite(currentZoom) && currentZoom >= 10) {
        const currentBearing = map.getBearing();
        safeEaseTo(
          map,
          {
            pitch: dimensionMode === '3d' ? 56 : 0,
            bearing: dimensionMode === '3d' && Number.isFinite(currentBearing) ? currentBearing : 0,
          },
          { duration: shouldReduceMotion() ? 0 : 650 }
        );
      }
    }, [dimensionMode, buildingsEnabled, safeEaseTo, shouldReduceMotion, sync3DBuildingsLayer]);

    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;
      syncVisualLayerVisibility(map, roadsEnabled, landmarksEnabled, labelDensity);
    }, [roadsEnabled, landmarksEnabled, labelDensity, syncVisualLayerVisibility]);

    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;
      syncItineraryRouteLayer(map, itineraryStops, isDarkStyleRef.current, showRouteLines);
    }, [itineraryStops, showRouteLines, syncItineraryRouteLayer]);

    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;
      syncRoadRouteLayer(
        map,
        activeRoute,
        alternativeRoutes,
        isDarkStyleRef.current,
        showRouteLines
      );
    }, [activeRoute, alternativeRoutes, showRouteLines, syncRoadRouteLayer]);

    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;
      for (const m of markerRefs.current) m.remove();
      markerRefs.current = [];
      if (!markersEnabled) return;

      const activeList =
        itineraryStops.length > 0 ? [...itineraryStops, ...markers.slice(0, 12)] : markers;
      for (const place of activeList) {
        if (!isValidCoord(place.lat, place.lng)) continue;
        const el = buildMarkerElement(place, place.id === selectedPlaceId, () => {
          stopAmbientRotation();
          onSelectPlaceRef.current(place);
        });
        const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([place.lng, place.lat])
          .addTo(map);
        markerRefs.current.push(marker);
      }
    }, [markers, itineraryStops, selectedPlaceId, markersEnabled, retrySeed, stopAmbientRotation]);

    useImperativeHandle(
      ref,
      () => ({
        flyToPlace: (place: GlobePlace, dim?: GlobeDimensionMode) => {
          const map = mapRef.current;
          if (!map || !isValidCoord(place.lat, place.lng)) return;
          const targetDim = dim ?? dimensionRef.current;
          const cam = getCityCameraOptions(place, targetDim);
          clearFlightTimer();

          onFlightChangeRef.current(true);
          const duration = safeFlyTo(map, cam, { maxDuration: 2400, curve: 1.4, essential: true });
          if (duration === 0) {
            onFlightChangeRef.current(false);
          } else {
            flightTimerRef.current = setTimeout(() => {
              onFlightChangeRef.current(false);
              if (mapRef.current) {
                onStatsChangeRef.current(computeBuildingStats(mapRef.current));
              }
            }, duration + 400);
          }
        },
        flyToGlobe: () => {
          const map = mapRef.current;
          if (!map) return;
          clearFlightTimer();
          onFlightChangeRef.current(true);
          const duration = safeFlyTo(map, GLOBE_INITIAL_CAMERA, {
            maxDuration: 2300,
            curve: 1.28,
            essential: true,
          });
          if (duration === 0) {
            onFlightChangeRef.current(false);
          } else {
            flightTimerRef.current = setTimeout(() => {
              onFlightChangeRef.current(false);
            }, duration + 400);
          }
        },
        fitCoordinates: (coords: Array<[number, number]>) => {
          const map = mapRef.current;
          if (!map) return;
          const safeCoords = sanitizeCoordinateList(coords);
          if (safeCoords.length === 0) return;

          if (isDegenerateBounds(safeCoords)) {
            safeFlyTo(
              map,
              {
                center: safeCoords[0],
                zoom: 14.2,
                pitch: dimensionRef.current === '3d' ? 45 : 0,
                bearing: 0,
              },
              { duration: shouldReduceMotion() ? 0 : 950, essential: true }
            );
            return;
          }

          ensureFiniteCamera(map);
          if (!isMapReadyForCamera(map)) {
            safeJumpTo(map, { center: safeCoords[0], zoom: 11, pitch: 0, bearing: 0 });
            return;
          }

          const container = map.getContainer();
          const padding =
            container.clientWidth > 220 && container.clientHeight > 320
              ? { top: 110, bottom: 130, left: 60, right: 60 }
              : { top: 24, bottom: 24, left: 24, right: 24 };

          try {
            const bounds = new maplibregl.LngLatBounds(safeCoords[0], safeCoords[0]);
            for (const c of safeCoords) bounds.extend(c);
            const fitted = map.cameraForBounds(bounds, { padding, maxZoom: 15.5 });
            if (fitted && fitted.center && Number.isFinite(fitted.zoom)) {
              const lngLat = maplibregl.LngLat.convert(fitted.center);
              if (isValidCoord(lngLat.lat, lngLat.lng)) {
                safeFlyTo(
                  map,
                  {
                    center: [lngLat.lng, lngLat.lat],
                    zoom: fitted.zoom,
                    pitch: 0,
                    bearing: typeof fitted.bearing === 'number' ? fitted.bearing : 0,
                  },
                  { duration: shouldReduceMotion() ? 0 : 1150, essential: true }
                );
                return;
              }
            }
          } catch {
            // Fall through to safe midpoint flyTo
          }

          const mid = safeCoords[Math.floor(safeCoords.length / 2)];
          safeFlyTo(map, { center: mid, zoom: 10, pitch: 0, bearing: 0 }, { duration: 900 });
        },
        cancelFlight: () => {
          const map = mapRef.current;
          stopAmbientRotation();
          clearFlightTimer();
          onFlightChangeRef.current(false);
          if (map) safeStop(map);
        },
        zoomIn: () => {
          const map = mapRef.current;
          if (!map) return;
          stopAmbientRotation();
          const current = ensureFiniteCamera(map);
          safeEaseTo(
            map,
            { zoom: Math.min(19, current.zoom + 1) },
            { duration: shouldReduceMotion() ? 0 : 280 }
          );
        },
        zoomOut: () => {
          const map = mapRef.current;
          if (!map) return;
          stopAmbientRotation();
          const current = ensureFiniteCamera(map);
          safeEaseTo(
            map,
            { zoom: Math.max(0.9, current.zoom - 1) },
            { duration: shouldReduceMotion() ? 0 : 280 }
          );
        },
        resetNorth: () => {
          const map = mapRef.current;
          if (!map) return;
          stopAmbientRotation();
          safeEaseTo(map, { bearing: 0 }, { duration: shouldReduceMotion() ? 0 : 420 });
        },
        resetCamera: () => {
          const map = mapRef.current;
          if (!map) return;
          stopAmbientRotation();
          const target = lastCameraTargetRef.current;
          if (viewMode === 'city' && target && isValidCoord(target.lat, target.lng)) {
            const cam = getCityCameraOptions(target, dimensionRef.current);
            safeFlyTo(map, cam, { duration: shouldReduceMotion() ? 0 : 950, essential: true });
          } else {
            safeFlyTo(map, GLOBE_INITIAL_CAMERA, {
              duration: shouldReduceMotion() ? 0 : 950,
              essential: true,
            });
          }
        },
        queryBuildingStats: () => {
          const map = mapRef.current;
          return map ? computeBuildingStats(map) : null;
        },
        retryLoad: () => {
          setTileError(null);
          setContextLost(false);
          setWebglSupported(detectWebGLSupport());
          setRetrySeed((s) => s + 1);
        },
      }),
      [
        clearFlightTimer,
        computeBuildingStats,
        ensureFiniteCamera,
        isMapReadyForCamera,
        safeEaseTo,
        safeFlyTo,
        safeJumpTo,
        safeStop,
        shouldReduceMotion,
        stopAmbientRotation,
        viewMode,
      ]
    );

    if (forceFallback || !webglSupported || contextLost) {
      return (
        <MapFallback2D
          reason={
            forceFallback
              ? '2D fallback preview was enabled manually.'
              : contextLost
              ? 'The browser WebGL graphics context was interrupted.'
              : 'WebGL hardware or software acceleration is not available in this browser.'
          }
          markers={markers}
          itineraryStops={itineraryStops}
          activeDestination={activeDestination}
          onSelectPlace={onSelectPlace}
          onRetry={() => {
            setContextLost(false);
            setWebglSupported(detectWebGLSupport());
            setRetrySeed((s) => s + 1);
          }}
        />
      );
    }

    const backdrop = getGlobeBackdropConfig(styleId);
    const showGlobeHalo = viewMode === 'globe' && atmosphereEnabled && effectivePerformance === 'high';

    return (
      <div
        className="relative w-full h-full overflow-hidden"
        style={{ background: backdrop.background }}
        data-testid="globe-canvas-wrapper"
        data-style-id={styleId}
        data-view-mode={viewMode}
        data-dimension-mode={dimensionMode}
        data-terrain={terrainEnabled ? 'on' : 'off'}
        data-performance={effectivePerformance}
      >
        {/* Subtle starfield visible behind Dark globe when zoomed out */}
        {backdrop.showStars && viewMode === 'globe' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-80 transition-opacity duration-700"
            style={DARK_STARFIELD_STYLE}
          />
        )}

        {/* Subtle Rayleigh-inspired atmospheric radial glow */}
        {showGlobeHalo && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-700"
            style={{
              background: `radial-gradient(circle at 50% 50%, ${backdrop.limbGlow} 0%, transparent 56%)`,
            }}
          />
        )}

        <div
          ref={containerRef}
          data-testid="globe-canvas"
          className="relative w-full h-full"
          aria-label="Interactive 3D Earth globe and 3D city map powered by MapLibre GL JS and OpenFreeMap"
        />

        {loadingStyle && <MapLoadingState />}

        {tileError && (
          <MapErrorState
            message={tileError}
            onRetry={() => {
              setTileError(null);
              setRetrySeed((s) => s + 1);
            }}
          />
        )}
      </div>
    );
  }
);
