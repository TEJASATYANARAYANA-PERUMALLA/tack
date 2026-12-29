import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  countries,
  countryAttractions,
  destinations,
  mapProviderCache,
  mapRouteSnapshots,
  mapUsageEvents,
  offlineMapRegions,
  ragKnowledgeChunks,
  savedMapPlaces,
  states,
  temples,
} from '../../../src/db/schema.ts';
import { INDIA_STATES_AND_UTS } from '../../../src/data/indiaRegions.ts';
import { INDIA_DESTINATION_CATALOG } from '../../../src/data/indiaCatalog.ts';
import { isValidCoord } from '../../../src/utils/globeExplorer.ts';
import { optimizeDayStops } from './itineraryOptimizerService.ts';
import { getPublicMapConfig } from './mapProviders.ts';
import { getWeatherForecastByCoords } from './weatherService.ts';

export interface JourneyStopInput {
  id: string;
  name: string;
  lat: number;
  lng: number;
  category?: 'indoor' | 'outdoor' | 'landmark' | 'dining' | 'lodging' | 'transit';
}

export function prepareJourneyWaypoints(params: {
  stops: JourneyStopInput[];
  optimizeOrder?: boolean;
  roundTrip?: boolean;
}): {
  orderedStops: JourneyStopInput[];
  distanceSavedKm: number;
  optimizationNotes: string[];
} {
  const valid = params.stops.filter((s) => isValidCoord(s.lat, s.lng)).slice(0, 10);
  if (valid.length < 2) {
    throw new Error('At least 2 stops with valid WGS84 coordinates are required.');
  }

  let orderedStops = [...valid];
  let distanceSavedKm = 0;
  let optimizationNotes: string[] = [];

  if (params.optimizeOrder && valid.length >= 3) {
    const opt = optimizeDayStops({
      stops: valid.map((s) => ({
        id: s.id,
        name: s.name,
        lat: s.lat,
        lng: s.lng,
        category: s.category === 'indoor' ? 'indoor' : s.category === 'dining' ? 'food' : 'outdoor',
      })),
      pace: 'moderate',
      wetWeather: false,
      accessibilityRequired: false,
    });
    const byId = new Map(valid.map((s) => [s.id, s]));
    orderedStops = opt.optimizedOrder
      .map((item) => byId.get(item.id))
      .filter((item): item is JourneyStopInput => Boolean(item));
    distanceSavedKm = opt.distanceSavedKm;
    optimizationNotes = opt.recommendations;
  }

  if (params.roundTrip && orderedStops.length >= 2) {
    const first = orderedStops[0];
    const last = orderedStops[orderedStops.length - 1];
    if (first.lat !== last.lat || first.lng !== last.lng) {
      orderedStops = [
        ...orderedStops,
        {
          id: `${first.id}-return`,
          name: `${first.name} (Return)`,
          lat: first.lat,
          lng: first.lng,
          category: first.category,
        },
      ];
    }
  }

  return { orderedStops, distanceSavedKm, optimizationNotes };
}

export async function getIndiaRegionsSummary() {
  const [dbStates, templeRows] = await Promise.all([
    db
      .select({
        code: states.code,
        name: states.name,
        capital: states.capital,
        zone: states.zone,
        officialTourismUrl: states.officialTourismUrl,
      })
      .from(states)
      .orderBy(states.name),
    db
      .select({
        stateCode: temples.stateCode,
        count: sql<number>`count(*)::int`,
      })
      .from(temples)
      .groupBy(temples.stateCode),
  ]);

  const templeCountByCode = new Map<string, number>();
  for (const row of templeRows) {
    templeCountByCode.set(row.stateCode.toUpperCase(), row.count);
  }

  const destCountByCode = new Map<string, number>();
  for (const entry of INDIA_DESTINATION_CATALOG) {
    const key = entry.stateCode.toUpperCase();
    destCountByCode.set(key, (destCountByCode.get(key) ?? 0) + 1);
  }

  const typeByCode = new Map<string, 'state' | 'union_territory'>();
  for (const r of INDIA_STATES_AND_UTS) {
    typeByCode.set(r.code.toUpperCase(), r.type);
  }

  const regions = dbStates.map((s) => {
    const code = s.code.toUpperCase();
    return {
      code,
      name: s.name,
      type: typeByCode.get(code) ?? 'state',
      capital: s.capital,
      zone: s.zone,
      officialTourismUrl: s.officialTourismUrl,
      destinationCount: destCountByCode.get(code) ?? 0,
      templeCount: templeCountByCode.get(code) ?? 0,
    };
  });

  const statesCount = regions.filter((r) => r.type === 'state').length;
  const utsCount = regions.filter((r) => r.type === 'union_territory').length;

  return {
    totalRegions: regions.length,
    statesCount,
    unionTerritoriesCount: utsCount,
    totalCatalogDestinations: INDIA_DESTINATION_CATALOG.length,
    regions,
  };
}

export async function getWeatherOverlayForCoords(params: {
  lat: number;
  lng: number;
  name?: string;
}) {
  const forecast = await getWeatherForecastByCoords({
    latitude: params.lat,
    longitude: params.lng,
    name: params.name,
    provider: 'open-meteo',
  });
  const c = forecast.current;
  const condLabel = c.condition?.label ?? 'Clear';
  const rainProb = c.precipitationProbabilityPct ?? 0;
  const windKmh = c.windSpeedKmh ?? 0;

  let outdoorAdvisory = 'Good conditions for outdoor sightseeing.';
  if (/rain|drizzle|shower|thunder|storm|snow/i.test(condLabel) || rainProb >= 60) {
    outdoorAdvisory = `Wet weather (${condLabel}, ${rainProb}% chance) — carry rain gear and consider indoor stops.`;
  } else if (windKmh >= 40) {
    outdoorAdvisory = `Gusty winds (${windKmh} km/h) — plan coastal or elevated viewpoints cautiously.`;
  }

  return {
    locationName: forecast.location.name || params.name || `${params.lat.toFixed(2)}, ${params.lng.toFixed(2)}`,
    latitude: forecast.location.latitude,
    longitude: forecast.location.longitude,
    temperatureC: c.temperatureC,
    feelsLikeC: c.feelsLikeC,
    humidityPct: c.humidityPct,
    windSpeedKmh: windKmh,
    precipitationProbabilityPct: rainProb,
    conditionLabel: condLabel,
    outdoorAdvisory,
    dataKind: 'forecast_model',
    provider: forecast.attribution || 'Open-Meteo (free keyless forecast API)',
    fetchedAt: new Date().toISOString(),
    disclaimer:
      'Open-Meteo forecast model output (not an official emergency warning or radar sensor reading).',
  };
}

export async function listUserOfflinePacks(userId: string) {
  return db
    .select()
    .from(offlineMapRegions)
    .where(and(eq(offlineMapRegions.userId, userId), eq(offlineMapRegions.status, 'ready')))
    .orderBy(desc(offlineMapRegions.downloadedAt))
    .limit(50);
}

export async function upsertUserOfflinePackMetadata(params: {
  userId: string;
  packKey: string;
  title: string;
  packType: 'destination' | 'route' | 'itinerary' | 'region';
  regionCode?: string;
  centerLat: number;
  centerLng: number;
  zoomLevel: number;
  itemCount: number;
  sizeBytes: number;
  includesBaseTiles?: boolean;
  sourceAttribution?: string;
}) {
  const [saved] = await db
    .insert(offlineMapRegions)
    .values({
      userId: params.userId,
      packKey: params.packKey.slice(0, 140),
      title: params.title.slice(0, 160),
      packType: params.packType,
      regionCode: (params.regionCode ?? '').slice(0, 16),
      centerLat: params.centerLat.toFixed(6),
      centerLng: params.centerLng.toFixed(6),
      zoomLevel: Math.min(20, Math.max(1, Math.round(params.zoomLevel))),
      itemCount: Math.max(1, Math.round(params.itemCount)),
      sizeBytes: Math.max(0, Math.min(250 * 1024 * 1024, Math.round(params.sizeBytes))),
      includesBaseTiles: Boolean(params.includesBaseTiles),
      status: 'ready',
      sourceAttribution: (params.sourceAttribution ?? 'TripMate Catalog / OpenStreetMap').slice(0, 180),
      downloadedAt: new Date(),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [offlineMapRegions.userId, offlineMapRegions.packKey],
      set: {
        title: params.title.slice(0, 160),
        itemCount: Math.max(1, Math.round(params.itemCount)),
        sizeBytes: Math.max(0, Math.min(250 * 1024 * 1024, Math.round(params.sizeBytes))),
        status: 'ready',
        updatedAt: new Date(),
      },
    })
    .returning();
  return saved;
}

export async function deleteUserOfflinePackMetadata(userId: string, id: string): Promise<boolean> {
  const deleted = await db
    .delete(offlineMapRegions)
    .where(and(eq(offlineMapRegions.id, id), eq(offlineMapRegions.userId, userId)))
    .returning({ id: offlineMapRegions.id });
  return deleted.length > 0;
}

export async function getAdminGeospatialOverview() {
  const [
    countryCount,
    stateCount,
    destCount,
    attractionCount,
    templeCount,
    ragCount,
    cacheCount,
    routeSnapshotCount,
    savedPlaceCount,
    offlineStats,
    usageStats,
    providerBreakdown,
  ] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(countries),
    db.select({ count: sql<number>`count(*)::int` }).from(states),
    db.select({ count: sql<number>`count(*)::int` }).from(destinations),
    db.select({ count: sql<number>`count(*)::int` }).from(countryAttractions),
    db.select({ count: sql<number>`count(*)::int` }).from(temples),
    db.select({ count: sql<number>`count(*)::int` }).from(ragKnowledgeChunks),
    db.select({ count: sql<number>`count(*)::int` }).from(mapProviderCache),
    db.select({ count: sql<number>`count(*)::int` }).from(mapRouteSnapshots),
    db.select({ count: sql<number>`count(*)::int` }).from(savedMapPlaces),
    db
      .select({
        packCount: sql<number>`count(*)::int`,
        totalBytes: sql<number>`coalesce(sum(${offlineMapRegions.sizeBytes}), 0)::bigint`,
      })
      .from(offlineMapRegions),
    db
      .select({
        totalRequests: sql<number>`count(*)::int`,
        cacheHits: sql<number>`count(*) filter (where ${mapUsageEvents.cacheHit} = true)::int`,
        errorRequests: sql<number>`count(*) filter (where ${mapUsageEvents.statusCode} >= 400 or ${mapUsageEvents.errorCode} is not null)::int`,
        avgLatencyMs: sql<number>`coalesce(avg(${mapUsageEvents.latencyMs}), 0)::int`,
      })
      .from(mapUsageEvents),
    db
      .select({
        providerCode: mapUsageEvents.providerCode,
        requests: sql<number>`count(*)::int`,
        cacheHits: sql<number>`count(*) filter (where ${mapUsageEvents.cacheHit} = true)::int`,
      })
      .from(mapUsageEvents)
      .groupBy(mapUsageEvents.providerCode)
      .orderBy(desc(sql`count(*)`))
      .limit(12),
  ]);

  const usage = usageStats[0] ?? { totalRequests: 0, cacheHits: 0, errorRequests: 0, avgLatencyMs: 0 };
  const cacheHitRatePct =
    usage.totalRequests > 0 ? Math.round((usage.cacheHits / usage.totalRequests) * 100) : 0;

  return {
    config: getPublicMapConfig(),
    datasets: {
      countries: countryCount[0]?.count ?? 0,
      indiaStatesAndUts: stateCount[0]?.count ?? 0,
      indiaCatalogDestinations: INDIA_DESTINATION_CATALOG.length,
      coreDestinations: destCount[0]?.count ?? 0,
      countryAttractions: attractionCount[0]?.count ?? 0,
      temples: templeCount[0]?.count ?? 0,
      ragChunksIndexed: ragCount[0]?.count ?? 0,
      cachedRoutes: routeSnapshotCount[0]?.count ?? 0,
      providerCacheEntries: cacheCount[0]?.count ?? 0,
      userSavedMapPlaces: savedPlaceCount[0]?.count ?? 0,
    },
    offline: {
      registeredPacks: offlineStats[0]?.packCount ?? 0,
      totalBytesReported: Number(offlineStats[0]?.totalBytes ?? 0),
      baseMapTilesOfflinePolicy:
        'Only user-saved destination, route, and itinerary packs are stored in browser IndexedDB. Full offline street tiles require a self-hosted PMTiles archive.',
    },
    telemetry: {
      totalRequests: usage.totalRequests,
      cacheHits: usage.cacheHits,
      cacheHitRatePct,
      errorRequests: usage.errorRequests,
      avgLatencyMs: usage.avgLatencyMs,
      providerBreakdown,
    },
    secretsExposed: false,
    checkedAt: new Date().toISOString(),
  };
}
