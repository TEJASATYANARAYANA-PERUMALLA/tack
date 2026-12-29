import crypto from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  mapProviderCache,
  mapRouteSnapshots,
  mapUsageEvents,
} from '../../../src/db/schema.ts';
import { getLocalGlobeCatalog } from '../../../src/utils/globeCatalog.ts';
import {
  FREE_MAP_ATTRIBUTION_HTML,
  FREE_MAP_ATTRIBUTION_TEXT,
  FREE_MAP_STYLES,
  FEATURED_3D_CITIES,
  findNearbyPlaces,
  haversineKm,
  isValidCoord,
  type FreeMapStyleOption,
  type GlobePlace,
  type GlobePlaceCategory,
} from '../../../src/utils/globeExplorer.ts';
import { logger } from '../utils/logger.ts';

// ---------------------------------------------------------------------------
// Replaceable Provider Interfaces (strictly zero-cost / swappable)
// ---------------------------------------------------------------------------

export interface MapTileProvider {
  readonly code: string;
  readonly name: string;
  readonly requiresApiKey: boolean;
  readonly billingRequired: boolean;
  readonly attributionText: string;
  readonly attributionHtml: string;
  readonly policyNote: string;
  getStyles(): FreeMapStyleOption[];
}

export interface TerrainProvider {
  readonly code: string;
  readonly name: string;
  readonly available: boolean;
  readonly requiresApiKey: boolean;
  readonly encoding: 'terrarium' | 'mapbox';
  readonly tileUrlTemplate: string | null;
  readonly maxZoom: number;
  readonly attribution: string;
  readonly policyNote: string;
}

export interface SatelliteProvider {
  readonly code: string;
  readonly name: string;
  readonly available: boolean;
  readonly reason: string;
}

export interface GeocodingResult {
  id: string;
  name: string;
  subtitle: string;
  city: string;
  region?: string;
  country?: string;
  category: GlobePlaceCategory;
  lat: number;
  lng: number;
  timezone?: string;
  sourceName: string;
  sourceUrl?: string;
  providerCode: string;
}

export interface GeocodingProvider {
  readonly code: string;
  readonly name: string;
  readonly requiresApiKey: boolean;
  search(query: string, limit: number): Promise<{
    results: GeocodingResult[];
    cacheHit: boolean;
    error?: string;
  }>;
}

export interface PlacesProvider {
  readonly code: string;
  readonly name: string;
  search(query: string, limit: number, category?: GlobePlaceCategory): GlobePlace[];
  nearby(params: {
    lat: number;
    lng: number;
    radiusKm: number;
    limit: number;
    categories?: GlobePlaceCategory[];
  }): Array<{ place: GlobePlace; distanceKm: number }>;
  list(params: { category?: GlobePlaceCategory; city?: string; limit: number }): GlobePlace[];
}

export type RoutingTravelMode = 'driving' | 'walking' | 'cycling';

export interface RouteStepSummary {
  instruction: string;
  distanceMeters: number;
  durationSeconds: number;
  name: string;
}

export interface ComputedRouteResult {
  routeId: string;
  providerCode: string;
  providerName: string;
  isPublicDemo: boolean;
  isRoadRouted: boolean;
  travelMode: RoutingTravelMode;
  distanceMeters: number;
  durationSeconds: number;
  geometry: {
    type: 'LineString';
    coordinates: Array<[number, number]>;
  };
  steps: RouteStepSummary[];
  disclaimer: string;
  cacheHit: boolean;
}

export interface RoutingProvider {
  readonly code: string;
  readonly name: string;
  readonly isPublicDemo: boolean;
  readonly requiresApiKey: boolean;
  readonly policyNote: string;
  computeRoutes(params: {
    waypoints: Array<{ lat: number; lng: number; label?: string }>;
    mode: RoutingTravelMode;
    alternatives: boolean;
  }): Promise<{
    ok: boolean;
    routes: ComputedRouteResult[];
    cacheHit: boolean;
    errorCode?: string;
    message?: string;
  }>;
}

export interface RagRetriever {
  readonly code: string;
  retrieve(query: string, limit: number): Promise<Array<{
    chunkKey: string;
    title: string;
    content: string;
    entityType: string;
    city: string;
    country: string;
    lat: number | null;
    lng: number | null;
    sourceName: string;
    sourceUrl: string;
    score: number;
  }>>;
}

export interface EmbeddingProvider {
  readonly code: string;
  readonly available: boolean;
  embed(texts: string[]): Promise<number[][] | null>;
}

// ---------------------------------------------------------------------------
// Safe Helper Utilities
// ---------------------------------------------------------------------------

const DEFAULT_OPENFREEMAP_BASE = 'https://tiles.openfreemap.org';
const DEFAULT_TERRARIUM_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const DEFAULT_OSRM_PUBLIC_URL = 'https://router.project-osrm.org';
const OPEN_METEO_GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';

const ALLOWED_CUSTOM_HOST_PROTOCOLS = new Set(['https:']);

export function sanitizeConfiguredHttpsBase(raw: string | undefined, fallback: string): string {
  const value = (raw ?? '').trim().replace(/\/+$/, '');
  if (!value) return fallback;
  try {
    const parsed = new URL(value);
    if (!ALLOWED_CUSTOM_HOST_PROTOCOLS.has(parsed.protocol)) return fallback;
    if (parsed.username || parsed.password) return fallback;
    return value;
  } catch {
    return fallback;
  }
}

export function normalizeCacheKey(parts: string[]): string {
  return crypto
    .createHash('sha256')
    .update(parts.map((p) => p.trim().toLowerCase()).join('|'))
    .digest('hex')
    .slice(0, 48);
}

const memoryCache = new Map<string, { value: Record<string, unknown>; expiresAt: number }>();
const MAX_MEMORY_CACHE = 250;

function readMemoryCache(key: string): Record<string, unknown> | null {
  const hit = memoryCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return hit.value;
}

function writeMemoryCache(key: string, value: Record<string, unknown>, ttlMs: number): void {
  if (memoryCache.size >= MAX_MEMORY_CACHE) {
    const oldest = memoryCache.keys().next().value;
    if (oldest) memoryCache.delete(oldest);
  }
  memoryCache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

async function readProviderCache(cacheKey: string): Promise<Record<string, unknown> | null> {
  const mem = readMemoryCache(cacheKey);
  if (mem) return mem;
  try {
    const [row] = await db
      .select({ payloadJson: mapProviderCache.payloadJson, expiresAt: mapProviderCache.expiresAt })
      .from(mapProviderCache)
      .where(and(eq(mapProviderCache.cacheKey, cacheKey), gt(mapProviderCache.expiresAt, new Date())))
      .limit(1);
    if (row) {
      writeMemoryCache(cacheKey, row.payloadJson, Math.max(60_000, row.expiresAt.getTime() - Date.now()));
      return row.payloadJson;
    }
  } catch {
    // Cache read failure must never break API responses
  }
  return null;
}

async function writeProviderCache(params: {
  cacheKey: string;
  providerCode: string;
  operation: string;
  payload: Record<string, unknown>;
  ttlMs: number;
}): Promise<void> {
  writeMemoryCache(params.cacheKey, params.payload, params.ttlMs);
  try {
    const expiresAt = new Date(Date.now() + params.ttlMs);
    await db
      .insert(mapProviderCache)
      .values({
        cacheKey: params.cacheKey,
        providerCode: params.providerCode,
        operation: params.operation,
        payloadJson: params.payload,
        cachedAt: new Date(),
        expiresAt,
      })
      .onConflictDoUpdate({
        target: mapProviderCache.cacheKey,
        set: {
          payloadJson: params.payload,
          cachedAt: new Date(),
          expiresAt,
        },
      });
  } catch {
    // Non-blocking cache write
  }
}

export function recordMapUsageEvent(entry: {
  userId?: string | null;
  providerCode: string;
  action: string;
  cacheHit: boolean;
  statusCode: number;
  latencyMs: number;
  errorCode?: string | null;
}): void {
  void db
    .insert(mapUsageEvents)
    .values({
      userId: entry.userId ?? null,
      providerCode: entry.providerCode,
      action: entry.action,
      cacheHit: entry.cacheHit,
      statusCode: entry.statusCode,
      latencyMs: Math.max(0, Math.round(entry.latencyMs)),
      errorCode: entry.errorCode ?? null,
    })
    .catch((err) => {
      logger.warn('Failed to write map usage event', {
        action: entry.action,
        error: err instanceof Error ? err.message : 'unknown',
      });
    });
}

// ---------------------------------------------------------------------------
// Concrete Zero-Cost Providers
// ---------------------------------------------------------------------------

export function createMapTileProvider(): MapTileProvider {
  const baseUrl = sanitizeConfiguredHttpsBase(
    process.env['MAP_TILE_STYLE_BASE_URL'],
    DEFAULT_OPENFREEMAP_BASE
  );
  return {
    code: 'openfreemap',
    name: 'OpenFreeMap Public Vector Tiles',
    requiresApiKey: false,
    billingRequired: false,
    attributionText: FREE_MAP_ATTRIBUTION_TEXT,
    attributionHtml: FREE_MAP_ATTRIBUTION_HTML,
    policyNote:
      'Free public vector tiles powered by OpenStreetMap & OpenMapTiles. No API key or billing required; no commercial uptime SLA.',
    getStyles: () =>
      FREE_MAP_STYLES.map((style) => ({
        ...style,
        url: baseUrl === DEFAULT_OPENFREEMAP_BASE ? style.url : `${baseUrl}/styles/${style.id}`,
      })),
  };
}

export function createTerrainProvider(): TerrainProvider {
  const configured = (process.env['TERRAIN_TILES_URL'] ?? '').trim();
  const safeTemplate =
    configured && configured.startsWith('https://') && configured.includes('{z}') && configured.includes('{x}') && configured.includes('{y}')
      ? configured
      : DEFAULT_TERRARIUM_TILES;
  return {
    code: configured ? 'custom_terrarium' : 'aws_open_data_terrarium',
    name: 'Open Elevation Terrain (Terrarium DEM)',
    available: true,
    requiresApiKey: false,
    encoding: 'terrarium',
    tileUrlTemplate: safeTemplate,
    maxZoom: 15,
    attribution: 'Terrain: Mapzen / AWS Open Data Terrarium (GMTED, SRTM, ETOPO1, NED)',
    policyNote: 'Public openly licensed raster-DEM elevation tiles used client-side for 3D terrain relief.',
  };
}

export function createSatelliteProvider(): SatelliteProvider {
  return {
    code: 'none',
    name: 'Satellite Imagery',
    available: false,
    reason:
      'No zero-cost, openly licensed high-resolution global satellite tile source is configured. Use 3D Vector, Dark Globe, or Terrain view instead.',
  };
}

export function createPlacesProvider(): PlacesProvider {
  return {
    code: 'tripmate_local_catalog',
    name: 'TripMate Verified Local Catalog',
    search: (query, limit, category) => {
      const q = query.trim().toLowerCase();
      const all = getLocalGlobeCatalog();
      const filtered = category ? all.filter((p) => p.category === category) : all;
      if (!q) return FEATURED_3D_CITIES.slice(0, limit);
      const exact: GlobePlace[] = [];
      const starts: GlobePlace[] = [];
      const contains: GlobePlace[] = [];
      for (const item of filtered) {
        const n = item.name.toLowerCase();
        const c = (item.city ?? '').toLowerCase();
        const s = (item.subtitle ?? '').toLowerCase();
        const country = (item.country ?? '').toLowerCase();
        if (n === q || c === q) exact.push(item);
        else if (n.startsWith(q) || c.startsWith(q) || country.startsWith(q)) starts.push(item);
        else if (n.includes(q) || c.includes(q) || s.includes(q) || country.includes(q)) contains.push(item);
        if (exact.length + starts.length + contains.length >= limit * 4) break;
      }
      return [...exact, ...starts, ...contains].slice(0, limit);
    },
    nearby: ({ lat, lng, radiusKm, limit, categories }) => {
      const all = getLocalGlobeCatalog();
      const pool =
        categories && categories.length > 0
          ? all.filter((p) => categories.includes(p.category))
          : all;
      return findNearbyPlaces({ lat, lng }, pool, radiusKm, limit);
    },
    list: ({ category, city, limit }) => {
      const all = getLocalGlobeCatalog();
      const cityLower = city?.trim().toLowerCase() ?? '';
      return all
        .filter((p) => {
          if (category && p.category !== category) return false;
          if (cityLower) {
            const matchCity = (p.city ?? '').toLowerCase().includes(cityLower);
            const matchSub = (p.subtitle ?? '').toLowerCase().includes(cityLower);
            const matchName = p.name.toLowerCase().includes(cityLower);
            if (!matchCity && !matchSub && !matchName) return false;
          }
          return true;
        })
        .slice(0, limit);
    },
  };
}

interface OpenMeteoGeoPayload {
  results?: Array<{
    id?: number;
    name?: string;
    latitude?: number;
    longitude?: number;
    country?: string;
    admin1?: string;
    timezone?: string;
    feature_code?: string;
  }>;
}

export function createGeocodingProvider(): GeocodingProvider {
  return {
    code: 'open_meteo_geocode',
    name: 'Open-Meteo Free Geocoding API',
    requiresApiKey: false,
    async search(query, limit) {
      const trimmed = query.trim();
      if (trimmed.length < 2) return { results: [], cacheHit: false };

      const cacheKey = normalizeCacheKey(['om-geo', trimmed, String(limit)]);
      const cached = await readProviderCache(cacheKey);
      if (cached && Array.isArray(cached['results'])) {
        return {
          results: cached['results'] as GeocodingResult[],
          cacheHit: true,
        };
      }

      const url = new URL(OPEN_METEO_GEOCODING_URL);
      url.searchParams.set('name', trimmed);
      url.searchParams.set('count', String(Math.min(12, Math.max(1, limit))));
      url.searchParams.set('language', 'en');
      url.searchParams.set('format', 'json');

      try {
        const res = await fetch(url.toString(), {
          signal: AbortSignal.timeout(6000),
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) {
          return {
            results: [],
            cacheHit: false,
            error: `Geocoding provider returned HTTP ${res.status}.`,
          };
        }
        const json = (await res.json()) as OpenMeteoGeoPayload;
        const results: GeocodingResult[] = (json.results ?? [])
          .filter((r) => typeof r.name === 'string' && isValidCoord(r.latitude, r.longitude))
          .map((r, idx) => {
            const name = r.name!.trim();
            const isCountry = typeof r.feature_code === 'string' && /^PCLI/i.test(r.feature_code);
            return {
              id: `om-${r.id ?? `${r.latitude!.toFixed(3)}-${r.longitude!.toFixed(3)}-${idx}`}`,
              name,
              subtitle: [r.admin1, r.country].filter(Boolean).join(', ') || 'Global destination',
              city: name,
              region: r.admin1,
              country: r.country,
              category: isCountry ? 'destination' : 'search_result',
              lat: r.latitude!,
              lng: r.longitude!,
              timezone: r.timezone,
              sourceName: 'Open-Meteo Geocoding (Free)',
              sourceUrl: 'https://open-meteo.com/en/docs/geocoding-api',
              providerCode: 'open_meteo_geocode',
            };
          });

        await writeProviderCache({
          cacheKey,
          providerCode: 'open_meteo_geocode',
          operation: 'search',
          payload: { results },
          ttlMs: 24 * 60 * 60 * 1000,
        });

        return { results, cacheHit: false };
      } catch (err) {
        return {
          results: [],
          cacheHit: false,
          error: err instanceof Error ? err.message : 'Geocoding request failed.',
        };
      }
    },
  };
}

interface OsrmRouteResponse {
  code?: string;
  message?: string;
  routes?: Array<{
    distance?: number;
    duration?: number;
    geometry?: { type?: string; coordinates?: Array<[number, number]> };
    legs?: Array<{
      steps?: Array<{
        name?: string;
        distance?: number;
        duration?: number;
        maneuver?: { type?: string; modifier?: string };
      }>;
    }>;
  }>;
}

function formatOsrmInstruction(step: {
  name?: string;
  maneuver?: { type?: string; modifier?: string };
}): string {
  const type = step.maneuver?.type ?? 'continue';
  const mod = step.maneuver?.modifier ? ` ${step.maneuver.modifier}` : '';
  const road = step.name?.trim() ? ` onto ${step.name.trim()}` : '';
  if (type === 'depart') return `Depart${mod}${road}`;
  if (type === 'arrive') return `Arrive at destination`;
  if (type === 'turn') return `Turn${mod}${road}`;
  if (type === 'roundabout' || type === 'rotary') return `Enter roundabout${road}`;
  return `Continue${mod}${road}`;
}

export function createRoutingProvider(): RoutingProvider {
  const configuredUrl = (process.env['ROUTING_PROVIDER_URL'] ?? '').trim();
  const baseUrl = sanitizeConfiguredHttpsBase(configuredUrl, DEFAULT_OSRM_PUBLIC_URL);
  const isPublicDemo = baseUrl === DEFAULT_OSRM_PUBLIC_URL;
  const providerCode = isPublicDemo ? 'osrm_public' : 'custom_routing';
  const providerName = isPublicDemo
    ? 'OSRM Public Demo Server (OpenStreetMap)'
    : 'Configured Self-Hosted OSRM Server';

  const profileMap: Record<RoutingTravelMode, string> = {
    driving: 'driving',
    walking: 'foot',
    cycling: 'bike',
  };

  return {
    code: providerCode,
    name: providerName,
    isPublicDemo,
    requiresApiKey: false,
    policyNote: isPublicDemo
      ? 'Uses the free public OSRM demo server for light exploration and testing only. Set ROUTING_PROVIDER_URL to a self-hosted OSRM instance for heavy production traffic.'
      : 'Uses your configured HTTPS routing server.',
    async computeRoutes({ waypoints, mode, alternatives }) {
      const valid = waypoints.filter((w) => isValidCoord(w.lat, w.lng));
      if (valid.length < 2) {
        return {
          ok: false,
          routes: [],
          cacheHit: false,
          errorCode: 'INVALID_WAYPOINTS',
          message: 'At least two valid waypoints are required to calculate a route.',
        };
      }
      if (valid.length > 12) {
        return {
          ok: false,
          routes: [],
          cacheHit: false,
          errorCode: 'TOO_MANY_WAYPOINTS',
          message: 'Maximum 12 waypoints per route calculation.',
        };
      }

      const coordString = valid.map((w) => `${w.lng.toFixed(5)},${w.lat.toFixed(5)}`).join(';');
      const routeKey = normalizeCacheKey([
        providerCode,
        mode,
        alternatives ? 'alt' : 'single',
        coordString,
      ]);

      // Check PostgreSQL snapshot cache first
      try {
        const [snapshot] = await db
          .select()
          .from(mapRouteSnapshots)
          .where(and(eq(mapRouteSnapshots.routeKey, routeKey), gt(mapRouteSnapshots.expiresAt, new Date())))
          .limit(1);
        if (snapshot && Array.isArray(snapshot.geometryJson['routes'])) {
          const cachedRoutes = (snapshot.geometryJson['routes'] as ComputedRouteResult[]).map((r) => ({
            ...r,
            cacheHit: true,
          }));
          return { ok: true, routes: cachedRoutes, cacheHit: true };
        }
      } catch {
        // Proceed live
      }

      const osrmProfile = profileMap[mode] ?? 'driving';
      const url = new URL(`${baseUrl}/route/v1/${osrmProfile}/${coordString}`);
      url.searchParams.set('overview', 'full');
      url.searchParams.set('geometries', 'geojson');
      url.searchParams.set('steps', 'true');
      url.searchParams.set('alternatives', alternatives ? 'true' : 'false');

      const disclaimer = isPublicDemo
        ? 'Road geometry computed via free OSRM public demo (OpenStreetMap). Demo server is intended for light exploration only — verify critical navigation.'
        : 'Road geometry computed via configured routing provider (OpenStreetMap data).';

      try {
        const res = await fetch(url.toString(), {
          signal: AbortSignal.timeout(8000),
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) {
          return {
            ok: false,
            routes: [],
            cacheHit: false,
            errorCode: `HTTP_${res.status}`,
            message: 'Free road routing service is temporarily unavailable.',
          };
        }
        const json = (await res.json()) as OsrmRouteResponse;
        if (json.code !== 'Ok' || !Array.isArray(json.routes) || json.routes.length === 0) {
          return {
            ok: false,
            routes: [],
            cacheHit: false,
            errorCode: json.code ?? 'NO_ROUTE',
            message:
              'No drivable/walkable road route was found between those coordinates. You can still view the straight-line stop order.',
          };
        }

        const normalized: ComputedRouteResult[] = json.routes
          .filter(
            (r) =>
              r.geometry?.type === 'LineString' &&
              Array.isArray(r.geometry.coordinates) &&
              r.geometry.coordinates.length >= 2
          )
          .slice(0, alternatives ? 3 : 1)
          .map((r, idx) => {
            const steps: RouteStepSummary[] = [];
            for (const leg of r.legs ?? []) {
              for (const st of leg.steps ?? []) {
                if (steps.length >= 24) break;
                steps.push({
                  instruction: formatOsrmInstruction(st),
                  distanceMeters: Math.round(st.distance ?? 0),
                  durationSeconds: Math.round(st.duration ?? 0),
                  name: st.name ?? '',
                });
              }
            }
            return {
              routeId: `route-${routeKey.slice(0, 8)}-${idx}`,
              providerCode,
              providerName,
              isPublicDemo,
              isRoadRouted: true,
              travelMode: mode,
              distanceMeters: Math.round(r.distance ?? 0),
              durationSeconds: Math.round(r.duration ?? 0),
              geometry: {
                type: 'LineString',
                coordinates: r.geometry!.coordinates!,
              },
              steps,
              disclaimer,
              cacheHit: false,
            };
          });

        if (normalized.length === 0) {
          return {
            ok: false,
            routes: [],
            cacheHit: false,
            errorCode: 'EMPTY_GEOMETRY',
            message: 'Routing provider returned no usable path geometry.',
          };
        }

        // Persist snapshot in DB (6-hour TTL)
        const primary = normalized[0];
        const expiresAt = new Date(Date.now() + 6 * 60 * 60 * 1000);
        try {
          await db
            .insert(mapRouteSnapshots)
            .values({
              routeKey,
              providerCode,
              travelMode: mode,
              originLabel: (valid[0].label ?? `${valid[0].lat.toFixed(3)},${valid[0].lng.toFixed(3)}`).slice(0, 140),
              destinationLabel: (valid[valid.length - 1].label ?? `${valid[valid.length - 1].lat.toFixed(3)},${valid[valid.length - 1].lng.toFixed(3)}`).slice(0, 140),
              distanceMeters: primary.distanceMeters,
              durationSeconds: primary.durationSeconds,
              geometryJson: { routes: normalized },
              isRoadRouted: true,
              disclaimer,
              cachedAt: new Date(),
              expiresAt,
            })
            .onConflictDoUpdate({
              target: mapRouteSnapshots.routeKey,
              set: {
                distanceMeters: primary.distanceMeters,
                durationSeconds: primary.durationSeconds,
                geometryJson: { routes: normalized },
                cachedAt: new Date(),
                expiresAt,
              },
            });
        } catch {
          // Non-blocking snapshot write
        }

        return { ok: true, routes: normalized, cacheHit: false };
      } catch (err) {
        return {
          ok: false,
          routes: [],
          cacheHit: false,
          errorCode: 'NETWORK_ERROR',
          message:
            err instanceof Error
              ? `Routing request failed (${err.name}).`
              : 'Free road routing service could not be reached.',
        };
      }
    },
  };
}

export function buildHonestStraightLineFallback(
  waypoints: Array<{ lat: number; lng: number; label?: string }>,
  reason: string
): ComputedRouteResult {
  const valid = waypoints.filter((w) => isValidCoord(w.lat, w.lng));
  let totalKm = 0;
  for (let i = 1; i < valid.length; i += 1) {
    const seg = haversineKm(valid[i - 1], valid[i]);
    if (Number.isFinite(seg)) totalKm += seg;
  }
  return {
    routeId: `straight-${Date.now()}`,
    providerCode: 'straight_line_fallback',
    providerName: 'Straight-Line Reference Only',
    isPublicDemo: false,
    isRoadRouted: false,
    travelMode: 'driving',
    distanceMeters: Math.round(totalKm * 1000),
    durationSeconds: 0,
    geometry: {
      type: 'LineString',
      coordinates: valid.map((w) => [w.lng, w.lat] as [number, number]),
    },
    steps: [],
    disclaimer: `Straight-line visual connection only — NOT road navigation. (${reason})`,
    cacheHit: false,
  };
}

export function getPublicMapConfig() {
  const tileProvider = createMapTileProvider();
  const terrainProvider = createTerrainProvider();
  const satelliteProvider = createSatelliteProvider();
  const routingProvider = createRoutingProvider();
  const geocodingProvider = createGeocodingProvider();
  const placesProvider = createPlacesProvider();

  return {
    budgetMode: 'strictly-zero',
    apiKeyRequired: false,
    billingRequired: false,
    tiles: {
      providerCode: tileProvider.code,
      providerName: tileProvider.name,
      styles: tileProvider.getStyles(),
      attributionText: tileProvider.attributionText,
      attributionHtml: tileProvider.attributionHtml,
      policyNote: tileProvider.policyNote,
    },
    terrain: {
      providerCode: terrainProvider.code,
      providerName: terrainProvider.name,
      available: terrainProvider.available,
      encoding: terrainProvider.encoding,
      tileUrlTemplate: terrainProvider.tileUrlTemplate,
      maxZoom: terrainProvider.maxZoom,
      attribution: terrainProvider.attribution,
      policyNote: terrainProvider.policyNote,
    },
    satellite: satelliteProvider,
    geocoding: {
      providerCode: geocodingProvider.code,
      providerName: geocodingProvider.name,
      requiresApiKey: geocodingProvider.requiresApiKey,
      policyNote: 'Local verified TripMate catalog checked first, then cached Open-Meteo Geocoding.',
    },
    places: {
      providerCode: placesProvider.code,
      providerName: placesProvider.name,
      totalCatalogEntries: getLocalGlobeCatalog().length,
    },
    routing: {
      providerCode: routingProvider.code,
      providerName: routingProvider.name,
      available: true,
      isPublicDemo: routingProvider.isPublicDemo,
      requiresApiKey: routingProvider.requiresApiKey,
      modes: ['driving', 'walking', 'cycling'],
      policyNote: routingProvider.policyNote,
    },
    buildings: {
      source: 'OpenMapTiles / OpenStreetMap vector tiles',
      photorealisticImagery: false,
      note: 'Actual OSM building footprints and height/levels attributes are extruded client-side in MapLibre GL JS. Untagged footprints use an explicitly labeled fallback extrusion.',
    },
    assistant: {
      available: true,
      ragEngine: 'postgresql-hybrid-lexical-vector',
      geminiConfigured: Boolean(process.env['GEMINI_API_KEY']),
      model: 'gemini-3.5-flash-lite',
      vectorExtensionAvailable: false,
      note: 'Answers are grounded in TripMate verified catalog data stored in PostgreSQL rag_knowledge_chunks. pgvector is not installed; uses BM25/TF-IDF hybrid retrieval plus optional JSONB embeddings.',
    },
  };
}
