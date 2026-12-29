import type {
  FreeMapStyleId,
  GlobeDimensionMode,
  GlobePlace,
  GlobePlaceCategory,
  GlobeViewMode,
  MapPerformanceMode,
} from './globeExplorer';

export interface MapLayerFlags {
  itinerary: boolean;
  savedPlaces: boolean;
  hotels: boolean;
  restaurants: boolean;
  temples: boolean;
  attractions: boolean;
  airports: boolean;
  railways: boolean;
  routes: boolean;
  intermediateStops: boolean;
}

export interface MapAccessibilityFlags {
  reducedMotion: boolean;
  highContrast: boolean;
  largerControls: boolean;
  keyboardShortcuts: boolean;
}

export interface MapVisualOptions {
  terrainExaggeration: number;
  atmosphereEnabled: boolean;
  solarLightingEnabled: boolean;
  performanceMode: MapPerformanceMode;
}

export interface Map3DPreferences {
  viewMode: GlobeViewMode;
  dimensionMode: GlobeDimensionMode;
  styleId: FreeMapStyleId;
  terrainEnabled: boolean;
  buildingsEnabled: boolean;
  roadsEnabled: boolean;
  landmarksEnabled: boolean;
  markersEnabled: boolean;
  labelDensity: 'standard' | 'reduced';
  followSelected: boolean;
  layers: MapLayerFlags;
  accessibility: MapAccessibilityFlags;
  visual?: MapVisualOptions;
  updatedAt?: string;
}

export const DEFAULT_MAP_VISUAL_OPTIONS: MapVisualOptions = {
  terrainExaggeration: 1.35,
  atmosphereEnabled: true,
  solarLightingEnabled: true,
  performanceMode: 'auto',
};

export const DEFAULT_MAP_3D_PREFERENCES: Map3DPreferences = {
  viewMode: 'globe',
  dimensionMode: '3d',
  styleId: 'liberty',
  terrainEnabled: true,
  buildingsEnabled: true,
  roadsEnabled: true,
  landmarksEnabled: true,
  markersEnabled: true,
  labelDensity: 'standard',
  followSelected: true,
  layers: {
    itinerary: true,
    savedPlaces: true,
    hotels: false,
    restaurants: false,
    temples: true,
    attractions: true,
    airports: false,
    railways: false,
    routes: true,
    intermediateStops: true,
  },
  accessibility: {
    reducedMotion: false,
    highContrast: false,
    largerControls: false,
    keyboardShortcuts: true,
  },
  visual: { ...DEFAULT_MAP_VISUAL_OPTIONS },
};

export const GUEST_MAP_PREFS_STORAGE_KEY = 'tripmate_guest_3d_map_prefs_v1';
export const MAP_VISUAL_PREFS_STORAGE_KEY = 'yatrasaathi_map_visual_opts_v1';

export function sanitizeTerrainExaggeration(value: unknown, fallback = 1.35): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0.5, Math.min(2.5, Math.round(value * 20) / 20));
}

export function mergeMapVisualOptions(
  raw: Partial<MapVisualOptions> | null | undefined
): MapVisualOptions {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_MAP_VISUAL_OPTIONS };
  const performanceMode: MapPerformanceMode =
    raw.performanceMode === 'high' || raw.performanceMode === 'low' ? raw.performanceMode : 'auto';
  return {
    terrainExaggeration: sanitizeTerrainExaggeration(
      raw.terrainExaggeration,
      DEFAULT_MAP_VISUAL_OPTIONS.terrainExaggeration
    ),
    atmosphereEnabled: raw.atmosphereEnabled !== false,
    solarLightingEnabled: raw.solarLightingEnabled !== false,
    performanceMode,
  };
}

export function mergeMap3DPreferences(
  raw: Partial<Map3DPreferences> | null | undefined
): Map3DPreferences {
  if (!raw || typeof raw !== 'object') return DEFAULT_MAP_3D_PREFERENCES;
  const styleId: FreeMapStyleId =
    raw.styleId && ['liberty', 'dark', 'positron', 'bright'].includes(raw.styleId)
      ? raw.styleId
      : DEFAULT_MAP_3D_PREFERENCES.styleId;
  return {
    viewMode: raw.viewMode === 'city' ? 'city' : 'globe',
    dimensionMode: raw.dimensionMode === '2d' ? '2d' : '3d',
    styleId,
    terrainEnabled:
      typeof raw.terrainEnabled === 'boolean'
        ? raw.terrainEnabled
        : DEFAULT_MAP_3D_PREFERENCES.terrainEnabled,
    buildingsEnabled: raw.buildingsEnabled !== false,
    roadsEnabled: raw.roadsEnabled !== false,
    landmarksEnabled: raw.landmarksEnabled !== false,
    markersEnabled: raw.markersEnabled !== false,
    labelDensity: raw.labelDensity === 'reduced' ? 'reduced' : 'standard',
    followSelected: raw.followSelected !== false,
    layers: {
      ...DEFAULT_MAP_3D_PREFERENCES.layers,
      ...(raw.layers ?? {}),
    },
    accessibility: {
      ...DEFAULT_MAP_3D_PREFERENCES.accessibility,
      ...(raw.accessibility ?? {}),
    },
    visual: mergeMapVisualOptions(raw.visual),
    updatedAt: raw.updatedAt,
  };
}

export function isCategoryVisibleInLayers(
  category: GlobePlaceCategory,
  layers: MapLayerFlags
): boolean {
  switch (category) {
    case 'temple':
    case 'sacred':
      return layers.temples;
    case 'attraction':
      return layers.attractions;
    case 'airport':
      return layers.airports;
    case 'railway':
      return layers.railways;
    case 'hotel':
      return layers.hotels;
    case 'itinerary_stop':
      return layers.itinerary;
    case 'city':
    case 'destination':
    case 'search_result':
    case 'user_location':
    case 'bus':
    case 'ferry':
    default:
      return true;
  }
}

export type MapTravelMode = 'driving' | 'walking' | 'cycling';

export interface RouteStepDTO {
  instruction: string;
  distanceMeters: number;
  durationSeconds: number;
  name: string;
}

export interface ComputedRouteDTO {
  routeId: string;
  providerCode: string;
  providerName: string;
  isPublicDemo: boolean;
  isRoadRouted: boolean;
  travelMode: MapTravelMode;
  distanceMeters: number;
  durationSeconds: number;
  geometry: {
    type: 'LineString';
    coordinates: Array<[number, number]>;
  };
  steps: RouteStepDTO[];
  disclaimer: string;
  cacheHit: boolean;
}

export interface SavedMapPlaceDTO {
  id: string;
  placeKey: string;
  name: string;
  subtitle: string;
  city: string;
  region: string;
  country: string;
  category: string;
  lat: number;
  lng: number;
  notes: string;
  sourceName: string;
  sourceUrl: string;
  detailRoute: string;
  createdAt: string;
}

export interface PublicMapConfigDTO {
  budgetMode: string;
  apiKeyRequired: boolean;
  billingRequired: boolean;
  tiles: {
    providerCode: string;
    providerName: string;
    styles: Array<{
      id: FreeMapStyleId;
      label: string;
      shortLabel: string;
      url: string;
      theme: 'light' | 'dark';
      hasNative3DBuildings: boolean;
      description: string;
    }>;
    attributionText: string;
    policyNote: string;
  };
  terrain: {
    providerCode: string;
    providerName: string;
    available: boolean;
    encoding: 'terrarium' | 'mapbox';
    tileUrlTemplate: string | null;
    maxZoom: number;
    attribution: string;
    policyNote: string;
  };
  satellite: {
    code: string;
    name: string;
    available: boolean;
    reason: string;
  };
  geocoding: {
    providerCode: string;
    providerName: string;
    requiresApiKey: boolean;
    policyNote: string;
  };
  places: {
    providerCode: string;
    providerName: string;
    totalCatalogEntries: number;
  };
  routing: {
    providerCode: string;
    providerName: string;
    available: boolean;
    isPublicDemo: boolean;
    requiresApiKey: boolean;
    modes: MapTravelMode[];
    policyNote: string;
  };
  buildings: {
    source: string;
    photorealisticImagery: boolean;
    note: string;
  };
  assistant: {
    available: boolean;
    ragEngine: string;
    geminiConfigured: boolean;
    model: string;
    vectorExtensionAvailable: boolean;
    note: string;
  };
}

export interface MapAssistantAction {
  type:
    | 'search_destination'
    | 'select_place'
    | 'highlight_marker'
    | 'show_nearby'
    | 'fit_route'
    | 'show_itinerary'
    | 'set_view_globe'
    | 'set_view_city';
  query?: string;
  placeId?: string;
  name?: string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  category?: string;
  originLat?: number;
  originLng?: number;
  originName?: string;
  destLat?: number;
  destLng?: number;
  destName?: string;
  mode?: MapTravelMode;
  tripId?: string;
  dimension?: GlobeDimensionMode;
}

export interface MapAssistantResponseDTO {
  reply: string;
  model: string;
  degraded: boolean;
  actions: MapAssistantAction[];
  sources: Array<{
    title: string;
    entityType: string;
    city: string;
    country: string;
    sourceName: string;
    sourceUrl: string;
    lat: number | null;
    lng: number | null;
  }>;
  ragNote: string;
}

export function formatRouteDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  if (meters < 10000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters / 1000).toLocaleString('en-US')} km`;
}

export function formatRouteDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  const totalMin = Math.max(1, Math.round(seconds / 60));
  if (totalMin < 60) return `${totalMin} min`;
  const hrs = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}

export function savedPlaceToGlobePlace(saved: SavedMapPlaceDTO): GlobePlace {
  return {
    id: saved.placeKey || saved.id,
    name: saved.name,
    subtitle: saved.subtitle || [saved.city, saved.country].filter(Boolean).join(', '),
    city: saved.city || undefined,
    region: saved.region || undefined,
    country: saved.country || undefined,
    category: (saved.category as GlobePlaceCategory) || 'destination',
    lat: saved.lat,
    lng: saved.lng,
    description: saved.notes || `Saved place from ${saved.sourceName}.`,
    sourceName: saved.sourceName,
    sourceUrl: saved.sourceUrl || undefined,
    detailRoute: saved.detailRoute || undefined,
    defaultZoom: 15.2,
    defaultPitch: 56,
  };
}
