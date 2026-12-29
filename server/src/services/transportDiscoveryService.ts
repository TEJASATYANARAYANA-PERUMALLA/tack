import { eq } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import { localities, transportRoutes } from '../../../src/db/schema.ts';
import { DESTINATIONS } from '../../../src/data/demoData.ts';
import {
  findIndiaCatalogEntry,
  INDIA_DESTINATION_CATALOG,
} from '../../../src/data/indiaCatalog.ts';
import { findRegionByCodeOrName } from '../../../src/data/indiaRegions.ts';
import {
  VERIFIED_INDIA_HUBS,
  type TransportHubType,
  type VerifiedIndiaHub,
} from '../../../src/data/indiaHubs.ts';
import {
  isServerMapsConfigured,
  searchPlacesTextServer,
  computeRoutesServer,
} from './mapsService.ts';
import {
  duffelFlightsAdapter,
  railPartnerAdapter,
  busPartnerAdapter,
  mobilityPartnerAdapter,
} from '../providers/index.ts';
import { logger } from '../utils/logger.ts';

export type TransportProviderStatusCode =
  | 'LIVE_OK'
  | 'PROVIDER_NOT_CONFIGURED'
  | 'NO_VERIFIED_SERVICE_FOUND'
  | 'PROVIDER_TEMPORARILY_UNAVAILABLE';

export interface ResolvedLocation {
  slug: string;
  name: string;
  stateCode?: string;
  stateName?: string;
  district?: string;
  countryCode: string;
  isInternational: boolean;
  lat: number | null;
  lng: number | null;
  formattedAddress: string;
  googlePlaceId?: string;
  source: 'india_catalog' | 'global_catalog' | 'verified_hub' | 'saved_locality' | 'google_places' | 'client_places' | 'unresolved_text';
  categories?: string[];
  ambiguousMatches?: Array<{ slug: string; name: string; district: string; stateName: string }>;
}

export interface NearbyHubResult {
  id: string;
  code: string;
  name: string;
  city: string;
  stateCode: string;
  hubType: TransportHubType;
  lat: number;
  lng: number;
  modes: Array<'flight' | 'train' | 'bus' | 'ferry' | 'road'>;
  straightLineKm: number;
  estimatedRoadKm: number;
  estimatedRoadMinutes: number;
  transferEstimateSource: 'straight_line_heuristic_estimate' | 'google_maps_routes_api';
  hubSource: 'verified_reference_catalog';
}

export interface JourneySegment {
  order: number;
  mode: 'flight' | 'train' | 'bus' | 'ferry' | 'taxi' | 'drive' | 'local_transfer';
  fromLabel: string;
  fromCode?: string;
  toLabel: string;
  toCode?: string;
  distanceKm?: number;
  estimatedDurationLabel?: string;
  dataKind: 'verified_hub_geometry' | 'estimated_road_transfer' | 'supplier_inventory_required';
  providerStatus: TransportProviderStatusCode;
  notes: string;
}

export interface MultimodalJourneyOption {
  id: string;
  label: string;
  summary: string;
  primaryMode: 'flight' | 'train' | 'bus' | 'ferry' | 'road';
  isDirect: boolean;
  providerStatus: TransportProviderStatusCode;
  providerName: string;
  segments: JourneySegment[];
  confirmedSchedule: false;
  confirmedFareINR: null;
  transferNotice: string;
}

export interface TransportDiscoveryReport {
  origin: ResolvedLocation;
  destination: ResolvedLocation;
  originHubs: {
    airports: NearbyHubResult[];
    railwayStations: NearbyHubResult[];
    busTerminals: NearbyHubResult[];
    ferryTerminals: NearbyHubResult[];
  };
  destinationHubs: {
    airports: NearbyHubResult[];
    railwayStations: NearbyHubResult[];
    busTerminals: NearbyHubResult[];
    ferryTerminals: NearbyHubResult[];
  };
  straightLineDistanceKm: number | null;
  roadRoute: {
    available: boolean;
    distanceMeters?: number;
    duration?: string;
    source: 'google_maps_routes_api' | 'not_computed_no_server_key' | 'unavailable';
  };
  providerStatuses: {
    flights: { status: TransportProviderStatusCode; provider: string; message: string };
    trains: { status: TransportProviderStatusCode; provider: string; message: string };
    buses: { status: TransportProviderStatusCode; provider: string; message: string };
    roadMobility: { status: TransportProviderStatusCode; provider: string; message: string };
    ferry: { status: TransportProviderStatusCode; provider: string; message: string };
  };
  journeys: MultimodalJourneyOption[];
  disclaimer: string;
  searchedAt: string;
}

export interface ClientLocationHint {
  name?: string;
  lat?: number;
  lng?: number;
  placeId?: string;
  formattedAddress?: string;
  stateName?: string;
  district?: string;
  countryCode?: string;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function estimateRoadKmAndMinutes(straightLineKm: number, isHillOrRemote = false): { km: number; minutes: number } {
  const windingFactor = isHillOrRemote ? 1.5 : 1.28;
  const avgSpeedKmh = isHillOrRemote ? 32 : 48;
  const km = Math.max(1, Math.round(straightLineKm * windingFactor));
  const minutes = Math.max(5, Math.round((km / avgSpeedKmh) * 60));
  return { km, minutes };
}

function formatDurationMinutes(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h <= 0) return `~${m} min`;
  return m > 0 ? `~${h}h ${m}m` : `~${h}h`;
}

export function findNearestHubsFromCoords(
  lat: number,
  lng: number,
  opts?: {
    hubType?: TransportHubType;
    limit?: number;
    maxRadiusKm?: number;
    isHillOrRemote?: boolean;
  }
): NearbyHubResult[] {
  const limit = opts?.limit ?? 3;
  const maxRadiusKm = opts?.maxRadiusKm ?? 650;
  const pool: VerifiedIndiaHub[] = opts?.hubType
    ? VERIFIED_INDIA_HUBS.filter((h) => h.hubType === opts.hubType)
    : VERIFIED_INDIA_HUBS;

  return pool
    .map((hub) => {
      const straightLineKm = haversineKm(lat, lng, hub.lat, hub.lng);
      const est = estimateRoadKmAndMinutes(straightLineKm, opts?.isHillOrRemote);
      return {
        id: hub.id,
        code: hub.code,
        name: hub.name,
        city: hub.city,
        stateCode: hub.stateCode,
        hubType: hub.hubType,
        lat: hub.lat,
        lng: hub.lng,
        modes: hub.modes,
        straightLineKm,
        estimatedRoadKm: est.km,
        estimatedRoadMinutes: est.minutes,
        transferEstimateSource: 'straight_line_heuristic_estimate' as const,
        hubSource: 'verified_reference_catalog' as const,
      };
    })
    .filter((h) => h.straightLineKm <= maxRadiusKm)
    .sort((a, b) => a.straightLineKm - b.straightLineKm)
    .slice(0, limit);
}

function groupNearestHubs(lat: number, lng: number, isHillOrRemote = false) {
  return {
    airports: findNearestHubsFromCoords(lat, lng, { hubType: 'airport', limit: 3, maxRadiusKm: 650, isHillOrRemote }),
    railwayStations: findNearestHubsFromCoords(lat, lng, { hubType: 'railway_station', limit: 3, maxRadiusKm: 500, isHillOrRemote }),
    busTerminals: findNearestHubsFromCoords(lat, lng, { hubType: 'bus_terminal', limit: 3, maxRadiusKm: 400, isHillOrRemote }),
    ferryTerminals: findNearestHubsFromCoords(lat, lng, { hubType: 'ferry_terminal', limit: 2, maxRadiusKm: 180, isHillOrRemote }),
  };
}

function toSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export async function persistResolvedLocality(loc: ResolvedLocation): Promise<void> {
  if (loc.lat === null || loc.lng === null || !loc.name.trim()) return;
  try {
    await db
      .insert(localities)
      .values({
        slug: loc.slug,
        name: loc.name,
        googlePlaceId: loc.googlePlaceId ?? null,
        stateCode: loc.stateCode ?? '',
        stateName: loc.stateName ?? '',
        district: loc.district ?? '',
        countryCode: loc.countryCode || 'IN',
        formattedAddress: loc.formattedAddress || loc.name,
        lat: loc.lat.toFixed(7),
        lng: loc.lng.toFixed(7),
        source: loc.source === 'google_places' || loc.source === 'client_places' ? 'google_places' : 'curated_catalog',
      })
      .onConflictDoNothing({ target: localities.slug });
  } catch (err) {
    logger.warn('Non-blocking locality persist skipped', {
      slug: loc.slug,
      error: err instanceof Error ? err.message : 'unknown',
    });
  }
}

export async function resolveUniversalLocation(
  query: string,
  hint?: ClientLocationHint,
  options?: { regionHint?: string; skipDb?: boolean; skipRemotePlaces?: boolean }
): Promise<ResolvedLocation> {
  const clean = query.trim();
  const lower = clean.toLowerCase();

  // 1. If the browser already resolved this location via Google Places API (New), accept and persist it immediately.
  if (hint && typeof hint.lat === 'number' && typeof hint.lng === 'number' && Number.isFinite(hint.lat) && Number.isFinite(hint.lng)) {
    const countryCode = (hint.countryCode || 'IN').toUpperCase();
    const stateRegion = hint.stateName ? findRegionByCodeOrName(hint.stateName) : undefined;
    const resolved: ResolvedLocation = {
      slug: hint.placeId ? `gp-${hint.placeId.slice(0, 32)}` : `loc-${toSlug(hint.name || clean)}-${Math.round(hint.lat * 100)}`,
      name: hint.name || clean,
      stateCode: stateRegion?.code,
      stateName: hint.stateName || stateRegion?.name,
      district: hint.district,
      countryCode,
      isInternational: countryCode !== 'IN',
      lat: hint.lat,
      lng: hint.lng,
      formattedAddress: hint.formattedAddress || hint.name || clean,
      googlePlaceId: hint.placeId,
      source: 'client_places',
    };
    if (!options?.skipDb) {
      await persistResolvedLocality(resolved);
    }
    return resolved;
  }

  // 2. Check exact duplicates / ambiguity in India catalog (e.g., Udaipur RJ vs Udaipur TR)
  const exactMatches = INDIA_DESTINATION_CATALOG.filter(
    (e) => e.name.toLowerCase() === lower || e.aliases.some((a) => a.toLowerCase() === lower)
  );
  if (exactMatches.length > 0) {
    const primary = exactMatches[0];
    return {
      slug: primary.slug,
      name: primary.name,
      stateCode: primary.stateCode,
      stateName: primary.stateName,
      district: primary.district,
      countryCode: 'IN',
      isInternational: false,
      lat: primary.lat,
      lng: primary.lng,
      formattedAddress: `${primary.name}, ${primary.district}, ${primary.stateName}, India`,
      source: 'india_catalog',
      categories: primary.categories,
      ...(exactMatches.length > 1
        ? {
            ambiguousMatches: exactMatches.map((m) => ({
              slug: m.slug,
              name: m.name,
              district: m.district,
              stateName: m.stateName,
            })),
          }
        : {}),
    };
  }

  // 2b. Check exact match in global DESTINATIONS guides before partial India matching
  const exactGlobalMatch = DESTINATIONS.find(
    (d) => d.id.toLowerCase() === lower || d.name.toLowerCase() === lower
  );
  if (exactGlobalMatch) {
    const pt = exactGlobalMatch.attractions[0];
    return {
      slug: exactGlobalMatch.id,
      name: exactGlobalMatch.name,
      stateName: exactGlobalMatch.stateOrCountry,
      countryCode: exactGlobalMatch.countryCode || (exactGlobalMatch.isInternational ? 'INTL' : 'IN'),
      isInternational: Boolean(exactGlobalMatch.isInternational),
      lat: pt?.lat ?? null,
      lng: pt?.lng ?? null,
      formattedAddress: `${exactGlobalMatch.name}, ${exactGlobalMatch.stateOrCountry}`,
      source: 'global_catalog',
    };
  }

  // 3. Check broader partial match in India-wide catalog (aliases, regional names, district)
  const indiaMatch = findIndiaCatalogEntry(clean);
  if (indiaMatch) {
    return {
      slug: indiaMatch.slug,
      name: indiaMatch.name,
      stateCode: indiaMatch.stateCode,
      stateName: indiaMatch.stateName,
      district: indiaMatch.district,
      countryCode: 'IN',
      isInternational: false,
      lat: indiaMatch.lat,
      lng: indiaMatch.lng,
      formattedAddress: `${indiaMatch.name}, ${indiaMatch.district}, ${indiaMatch.stateName}, India`,
      source: 'india_catalog',
      categories: indiaMatch.categories,
    };
  }

  // 4. Check existing global + domestic DESTINATIONS guides (preserves Tokyo, Paris, Dubai, Sydney, etc.)
  const globalMatch = DESTINATIONS.find(
    (d) => d.id.toLowerCase() === lower || d.name.toLowerCase().includes(lower) || lower.includes(d.name.toLowerCase())
  );
  if (globalMatch) {
    const pt = globalMatch.attractions[0];
    return {
      slug: globalMatch.id,
      name: globalMatch.name,
      stateName: globalMatch.stateOrCountry,
      countryCode: globalMatch.countryCode || (globalMatch.isInternational ? 'INTL' : 'IN'),
      isInternational: Boolean(globalMatch.isInternational),
      lat: pt?.lat ?? null,
      lng: pt?.lng ?? null,
      formattedAddress: `${globalMatch.name}, ${globalMatch.stateOrCountry}`,
      source: 'global_catalog',
    };
  }

  // 5. Check verified Indian airport/station/bus hub codes or names
  const hubMatch = VERIFIED_INDIA_HUBS.find(
    (h) =>
      h.code.toLowerCase() === lower ||
      h.city.toLowerCase() === lower ||
      h.name.toLowerCase().includes(lower)
  );
  if (hubMatch) {
    const region = findRegionByCodeOrName(hubMatch.stateCode);
    return {
      slug: `hub-${hubMatch.id}`,
      name: hubMatch.city,
      stateCode: hubMatch.stateCode,
      stateName: region?.name ?? hubMatch.stateCode,
      countryCode: 'IN',
      isInternational: false,
      lat: hubMatch.lat,
      lng: hubMatch.lng,
      formattedAddress: `${hubMatch.name}, ${hubMatch.city}, ${region?.name ?? ''}, India`.replace(/, ,/g, ','),
      source: 'verified_hub',
    };
  }

  // 6. Check previously persisted localities in Cloud SQL
  if (!options?.skipDb) {
    try {
      const saved = await db
        .select()
        .from(localities)
        .where(eq(localities.slug, `loc-${toSlug(clean)}`))
        .limit(1);
      if (saved.length > 0) {
        const s = saved[0];
        return {
          slug: s.slug,
          name: s.name,
          stateCode: s.stateCode || undefined,
          stateName: s.stateName || undefined,
          district: s.district || undefined,
          countryCode: s.countryCode,
          isInternational: s.countryCode !== 'IN',
          lat: Number(s.lat),
          lng: Number(s.lng),
          formattedAddress: s.formattedAddress,
          googlePlaceId: s.googlePlaceId ?? undefined,
          source: 'saved_locality',
        };
      }
    } catch {
      // Non-fatal DB read fallback
    }
  }

  // 7. Dynamically resolve ANY unknown town/village/place via Google Places API (New) when server key is configured
  if (!options?.skipRemotePlaces && isServerMapsConfigured()) {
    const remote = await searchPlacesTextServer({
      textQuery: clean,
      maxResultCount: 1,
      regionCode: options?.regionHint,
    });
    if (remote.ok) {
      const payload = remote.data as {
        places?: Array<{
          id?: string;
          displayName?: { text?: string };
          formattedAddress?: string;
          location?: { latitude?: number; longitude?: number };
          addressComponents?: Array<{ longText?: string; shortText?: string; types?: string[] }>;
        }>;
      };
      const first = payload.places?.[0];
      if (first?.location && typeof first.location.latitude === 'number' && typeof first.location.longitude === 'number') {
        const comps = first.addressComponents ?? [];
        const findComp = (t: string) => comps.find((c) => c.types?.includes(t));
        const countryComp = findComp('country');
        const stateComp = findComp('administrative_area_level_1');
        const districtComp = findComp('administrative_area_level_2') || findComp('locality');
        const countryCode = (countryComp?.shortText || 'IN').toUpperCase();
        const region = stateComp?.longText ? findRegionByCodeOrName(stateComp.longText) : undefined;
        const resolved: ResolvedLocation = {
          slug: first.id ? `gp-${first.id.slice(0, 32)}` : `loc-${toSlug(clean)}`,
          name: first.displayName?.text || clean,
          stateCode: region?.code,
          stateName: stateComp?.longText ?? region?.name,
          district: districtComp?.longText,
          countryCode,
          isInternational: countryCode !== 'IN',
          lat: first.location.latitude,
          lng: first.location.longitude,
          formattedAddress: first.formattedAddress || clean,
          googlePlaceId: first.id,
          source: 'google_places',
        };
        if (!options?.skipDb) {
          await persistResolvedLocality(resolved);
        }
        return resolved;
      }
    }
  }

  // 8. Accept the location gracefully without rejecting it — caller can refine via browser Google Places picker
  return {
    slug: `loc-${toSlug(clean)}`,
    name: clean,
    countryCode: 'IN',
    isInternational: false,
    lat: null,
    lng: null,
    formattedAddress: clean,
    source: 'unresolved_text',
  };
}

export async function discoverMultimodalJourneys(params: {
  origin: string;
  destination: string;
  originHint?: ClientLocationHint;
  destinationHint?: ClientLocationHint;
  skipDb?: boolean;
  skipRemoteMaps?: boolean;
}): Promise<TransportDiscoveryReport> {
  const [originLoc, destLoc] = await Promise.all([
    resolveUniversalLocation(params.origin, params.originHint, {
      skipDb: params.skipDb,
      skipRemotePlaces: params.skipRemoteMaps,
    }),
    resolveUniversalLocation(params.destination, params.destinationHint, {
      skipDb: params.skipDb,
      skipRemotePlaces: params.skipRemoteMaps,
    }),
  ]);

  const isOriginHill = Boolean(originLoc.categories?.some((c) => c === 'Hill Station' || c === 'Adventure'));
  const isDestHill = Boolean(destLoc.categories?.some((c) => c === 'Hill Station' || c === 'Adventure'));
  const isIslandDest = Boolean(
    destLoc.categories?.includes('Island') || destLoc.stateCode === 'AN' || destLoc.stateCode === 'LD'
  );

  const originHubs =
    originLoc.lat !== null && originLoc.lng !== null && !originLoc.isInternational
      ? groupNearestHubs(originLoc.lat, originLoc.lng, isOriginHill)
      : { airports: [], railwayStations: [], busTerminals: [], ferryTerminals: [] };

  const destHubs =
    destLoc.lat !== null && destLoc.lng !== null && !destLoc.isInternational
      ? groupNearestHubs(destLoc.lat, destLoc.lng, isDestHill)
      : { airports: [], railwayStations: [], busTerminals: [], ferryTerminals: [] };

  const straightLineDistanceKm =
    originLoc.lat !== null && originLoc.lng !== null && destLoc.lat !== null && destLoc.lng !== null
      ? haversineKm(originLoc.lat, originLoc.lng, destLoc.lat, destLoc.lng)
      : null;

  const flightStatus: TransportProviderStatusCode = duffelFlightsAdapter.isConfigured()
    ? 'NO_VERIFIED_SERVICE_FOUND'
    : 'PROVIDER_NOT_CONFIGURED';
  const trainStatus: TransportProviderStatusCode = railPartnerAdapter.isConfigured()
    ? 'PROVIDER_TEMPORARILY_UNAVAILABLE'
    : 'PROVIDER_NOT_CONFIGURED';
  const busStatus: TransportProviderStatusCode = busPartnerAdapter.isConfigured()
    ? 'PROVIDER_TEMPORARILY_UNAVAILABLE'
    : 'PROVIDER_NOT_CONFIGURED';
  const roadStatus: TransportProviderStatusCode = mobilityPartnerAdapter.isConfigured()
    ? 'PROVIDER_TEMPORARILY_UNAVAILABLE'
    : 'PROVIDER_NOT_CONFIGURED';
  const ferryStatus: TransportProviderStatusCode = 'PROVIDER_NOT_CONFIGURED';

  // Optional live Google Maps road route if server key is configured
  let roadRoute: TransportDiscoveryReport['roadRoute'] = {
    available: false,
    source: 'not_computed_no_server_key',
  };
  if (!params.skipRemoteMaps && !originLoc.isInternational && !destLoc.isInternational && !isIslandDest && isServerMapsConfigured()) {
    const res = await computeRoutesServer({
      origin:
        originLoc.lat !== null && originLoc.lng !== null
          ? { latitude: originLoc.lat, longitude: originLoc.lng }
          : { address: originLoc.formattedAddress },
      destination:
        destLoc.lat !== null && destLoc.lng !== null
          ? { latitude: destLoc.lat, longitude: destLoc.lng }
          : { address: destLoc.formattedAddress },
      travelMode: 'DRIVE',
    });
    if (res.ok) {
      const first = (res.data as { routes?: Array<{ distanceMeters?: number; duration?: string }> }).routes?.[0];
      if (first) {
        roadRoute = {
          available: true,
          distanceMeters: first.distanceMeters,
          duration: first.duration,
          source: 'google_maps_routes_api',
        };
      } else {
        roadRoute = { available: false, source: 'unavailable' };
      }
    } else {
      roadRoute = { available: false, source: 'unavailable' };
    }
  }

  const journeys: MultimodalJourneyOption[] = [];

  // A. Rail + Onward Road Transfer (domestic mainland only)
  const oRail = originHubs.railwayStations[0];
  const dRail = destHubs.railwayStations[0];
  if (!originLoc.isInternational && !destLoc.isInternational && !isIslandDest && oRail && dRail) {
    const segs: JourneySegment[] = [];
    if (oRail.straightLineKm > 6) {
      segs.push({
        order: segs.length + 1,
        mode: 'local_transfer',
        fromLabel: originLoc.name,
        toLabel: `${oRail.name} (${oRail.code})`,
        toCode: oRail.code,
        distanceKm: oRail.estimatedRoadKm,
        estimatedDurationLabel: formatDurationMinutes(oRail.estimatedRoadMinutes),
        dataKind: 'estimated_road_transfer',
        providerStatus: 'PROVIDER_NOT_CONFIGURED',
        notes: 'Estimated road transfer from origin to nearest verified boarding station.',
      });
    }
    segs.push({
      order: segs.length + 1,
      mode: 'train',
      fromLabel: `${oRail.name} (${oRail.code})`,
      fromCode: oRail.code,
      toLabel: `${dRail.name} (${dRail.code})`,
      toCode: dRail.code,
      distanceKm: haversineKm(oRail.lat, oRail.lng, dRail.lat, dRail.lng),
      dataKind: 'supplier_inventory_required',
      providerStatus: trainStatus,
      notes: 'Authorized Indian Railways / IRCTC partner API required for live train schedules, fares, and seat availability. No scraping is performed.',
    });
    if (dRail.straightLineKm > 6) {
      segs.push({
        order: segs.length + 1,
        mode: 'taxi',
        fromLabel: `${dRail.name} (${dRail.code})`,
        fromCode: dRail.code,
        toLabel: destLoc.name,
        distanceKm: dRail.estimatedRoadKm,
        estimatedDurationLabel: formatDurationMinutes(dRail.estimatedRoadMinutes),
        dataKind: 'estimated_road_transfer',
        providerStatus: roadStatus,
        notes: `Estimated road transfer (${dRail.estimatedRoadKm} km est., ${formatDurationMinutes(dRail.estimatedRoadMinutes)}). Confirm actual taxi fare before booking.`,
      });
    }
    journeys.push({
      id: `mm-rail-${oRail.code}-${dRail.code}`,
      label: dRail.straightLineKm > 6 ? 'Train + Road Transfer' : 'Train Connection',
      summary: `${oRail.city} (${oRail.code}) → ${dRail.city} (${dRail.code})${dRail.straightLineKm > 6 ? ` → ${destLoc.name}` : ''}`,
      primaryMode: 'train',
      isDirect: oRail.straightLineKm <= 6 && dRail.straightLineKm <= 6,
      providerStatus: trainStatus,
      providerName: railPartnerAdapter.name,
      segments: segs,
      confirmedSchedule: false,
      confirmedFareINR: null,
      transferNotice:
        'Station codes are from the verified reference catalog. Train timings and transfer buffers must be confirmed against an authorized rail provider.',
    });
  }

  // B. Flight + Airport Transfer (domestic & international)
  const oAir = originHubs.airports[0];
  const dAir = destHubs.airports[0];
  if (originLoc.isInternational || destLoc.isInternational || (oAir && dAir && oAir.code !== dAir.code)) {
    const segs: JourneySegment[] = [];
    if (oAir && oAir.straightLineKm > 10) {
      segs.push({
        order: segs.length + 1,
        mode: 'local_transfer',
        fromLabel: originLoc.name,
        toLabel: `${oAir.name} (${oAir.code})`,
        toCode: oAir.code,
        distanceKm: oAir.estimatedRoadKm,
        estimatedDurationLabel: formatDurationMinutes(oAir.estimatedRoadMinutes),
        dataKind: 'estimated_road_transfer',
        providerStatus: roadStatus,
        notes: 'Estimated airport access transfer (straight-line heuristic).',
      });
    }
    segs.push({
      order: segs.length + 1,
      mode: 'flight',
      fromLabel: oAir ? `${oAir.name} (${oAir.code})` : originLoc.name,
      fromCode: oAir?.code,
      toLabel: dAir ? `${dAir.name} (${dAir.code})` : destLoc.name,
      toCode: dAir?.code,
      distanceKm: straightLineDistanceKm ?? undefined,
      dataKind: 'supplier_inventory_required',
      providerStatus: flightStatus,
      notes: 'Live airline schedules and fares require Duffel/GDS credentials (`DUFFEL_API_KEY`).',
    });
    if (dAir && dAir.straightLineKm > 10) {
      segs.push({
        order: segs.length + 1,
        mode: isIslandDest ? 'ferry' : 'taxi',
        fromLabel: `${dAir.name} (${dAir.code})`,
        fromCode: dAir.code,
        toLabel: destLoc.name,
        distanceKm: dAir.estimatedRoadKm,
        estimatedDurationLabel: formatDurationMinutes(dAir.estimatedRoadMinutes),
        dataKind: 'estimated_road_transfer',
        providerStatus: isIslandDest ? ferryStatus : roadStatus,
        notes: isIslandDest
          ? 'Island destinations may require an authorized ferry or boat connection from the arrival port.'
          : 'Estimated airport-to-destination road transfer.',
      });
    }
    journeys.push({
      id: `mm-flight-${oAir?.code ?? 'ORG'}-${dAir?.code ?? 'DST'}`,
      label: dAir && dAir.straightLineKm > 10 ? (isIslandDest ? 'Flight + Ferry/Transfer' : 'Flight + Taxi') : 'Flight Option',
      summary: `${oAir ? `${oAir.city} (${oAir.code})` : originLoc.name} → ${dAir ? `${dAir.city} (${dAir.code})` : destLoc.name}${dAir && dAir.straightLineKm > 10 ? ` → ${destLoc.name}` : ''}`,
      primaryMode: 'flight',
      isDirect: Boolean(!originLoc.isInternational && !destLoc.isInternational && oAir && oAir.straightLineKm <= 10 && dAir && dAir.straightLineKm <= 10),
      providerStatus: flightStatus,
      providerName: duffelFlightsAdapter.name,
      segments: segs,
      confirmedSchedule: false,
      confirmedFareINR: null,
      transferNotice: 'Airport IATA codes are reference data. Allow check-in, security, and transfer buffer times.',
    });
  }

  // C. Intercity Bus + Last-Mile Transfer
  const oBus = originHubs.busTerminals[0];
  const dBus = destHubs.busTerminals[0];
  if (!originLoc.isInternational && !destLoc.isInternational && !isIslandDest && oBus && dBus) {
    const segs: JourneySegment[] = [
      {
        order: 1,
        mode: 'bus',
        fromLabel: `${oBus.name} (${oBus.city})`,
        fromCode: oBus.code,
        toLabel: `${dBus.name} (${dBus.city})`,
        toCode: dBus.code,
        distanceKm: haversineKm(oBus.lat, oBus.lng, dBus.lat, dBus.lng),
        dataKind: 'supplier_inventory_required',
        providerStatus: busStatus,
        notes: 'Authorized intercity bus aggregator API (`BUS_PARTNER_API_KEY`) required for live timings and seats.',
      },
    ];
    if (dBus.straightLineKm > 8) {
      segs.push({
        order: 2,
        mode: 'taxi',
        fromLabel: dBus.name,
        toLabel: destLoc.name,
        distanceKm: dBus.estimatedRoadKm,
        estimatedDurationLabel: formatDurationMinutes(dBus.estimatedRoadMinutes),
        dataKind: 'estimated_road_transfer',
        providerStatus: roadStatus,
        notes: 'Estimated onward road transfer from nearest major bus terminal.',
      });
    }
    journeys.push({
      id: `mm-bus-${oBus.code}-${dBus.code}`,
      label: dBus.straightLineKm > 8 ? 'Bus + Local Transfer' : 'Intercity Bus',
      summary: `${oBus.city} → ${dBus.city}${dBus.straightLineKm > 8 ? ` → ${destLoc.name}` : ''}`,
      primaryMode: 'bus',
      isDirect: dBus.straightLineKm <= 8,
      providerStatus: busStatus,
      providerName: busPartnerAdapter.name,
      segments: segs,
      confirmedSchedule: false,
      confirmedFareINR: null,
      transferNotice: 'No scraping of bus portals is performed; confirm schedules via authorized operators.',
    });
  }

  // D. Direct Road / Private Taxi / Driving Route
  if (!originLoc.isInternational && !destLoc.isInternational && !isIslandDest && straightLineDistanceKm !== null && straightLineDistanceKm > 0) {
    const est = estimateRoadKmAndMinutes(straightLineDistanceKm, isOriginHill || isDestHill);
    const liveDistKm = roadRoute.distanceMeters ? Math.round(roadRoute.distanceMeters / 1000) : est.km;
    journeys.push({
      id: `mm-road-${originLoc.slug}-${destLoc.slug}`,
      label: 'Road Drive / Private Taxi',
      summary: `${originLoc.name} → ${destLoc.name} (${liveDistKm} km ${roadRoute.available ? 'Google Routes' : 'est.'})`,
      primaryMode: 'road',
      isDirect: true,
      providerStatus: roadRoute.available ? 'LIVE_OK' : roadStatus,
      providerName: roadRoute.available ? 'Google Maps Routes API' : mobilityPartnerAdapter.name,
      segments: [
        {
          order: 1,
          mode: 'drive',
          fromLabel: originLoc.name,
          toLabel: destLoc.name,
          distanceKm: liveDistKm,
          estimatedDurationLabel: roadRoute.duration ?? formatDurationMinutes(est.minutes),
          dataKind: roadRoute.available ? 'verified_hub_geometry' : 'estimated_road_transfer',
          providerStatus: roadRoute.available ? 'LIVE_OK' : roadStatus,
          notes: roadRoute.available
            ? 'Distance and duration from Google Maps Routes API. Taxi/rental rates require supplier API.'
            : 'Heuristic distance estimate based on straight-line coordinates. Use interactive map for exact driving route.',
        },
      ],
      confirmedSchedule: false,
      confirmedFareINR: null,
      transferNotice: 'Google Maps provides geographic road routing only, not live taxi/rental booking inventory.',
    });
  }

  // E. Ferry option when destination or origin is near a verified ferry jetty (Andaman, Lakshadweep, Majuli, Alibaug)
  const dFerry = destHubs.ferryTerminals[0];
  if (!originLoc.isInternational && !destLoc.isInternational && dFerry && dFerry.straightLineKm <= 80) {
    journeys.push({
      id: `mm-ferry-${dFerry.code}`,
      label: 'Ferry / Boat Link',
      summary: `Connect via ${dFerry.name} → ${destLoc.name}`,
      primaryMode: 'ferry',
      isDirect: false,
      providerStatus: ferryStatus,
      providerName: 'Authorized Ferry / Coastal Operator',
      segments: [
        {
          order: 1,
          mode: 'ferry',
          fromLabel: `${dFerry.city} Port`,
          fromCode: dFerry.code,
          toLabel: destLoc.name,
          distanceKm: dFerry.straightLineKm,
          dataKind: 'supplier_inventory_required',
          providerStatus: ferryStatus,
          notes: 'Live ferry timings and weather advisories require authorized port/operator integration.',
        },
      ],
      confirmedSchedule: false,
      confirmedFareINR: null,
      transferNotice: 'Sea and river ferry departures are subject to weather and local permits.',
    });
  }

  const report: TransportDiscoveryReport = {
    origin: originLoc,
    destination: destLoc,
    originHubs,
    destinationHubs: destHubs,
    straightLineDistanceKm,
    roadRoute,
    providerStatuses: {
      flights: {
        status: flightStatus,
        provider: duffelFlightsAdapter.name,
        message: duffelFlightsAdapter.isConfigured()
          ? 'Flight provider configured; query endpoint for live offers.'
          : 'PROVIDER_NOT_CONFIGURED: Set DUFFEL_API_KEY to enable live flight schedules and fares.',
      },
      trains: {
        status: trainStatus,
        provider: railPartnerAdapter.name,
        message: railPartnerAdapter.isConfigured()
          ? 'Authorized rail credential detected; bind approved IRCTC/partner contract endpoint.'
          : 'PROVIDER_NOT_CONFIGURED: Set RAIL_PARTNER_API_KEY with an IRCTC-authorized partner. No scraping is performed.',
      },
      buses: {
        status: busStatus,
        provider: busPartnerAdapter.name,
        message: busPartnerAdapter.isConfigured()
          ? 'Bus partner key detected; bind authorized operator contract.'
          : 'PROVIDER_NOT_CONFIGURED: Set BUS_PARTNER_API_KEY for live intercity bus inventory.',
      },
      roadMobility: {
        status: roadStatus,
        provider: mobilityPartnerAdapter.name,
        message: mobilityPartnerAdapter.isConfigured()
          ? 'Mobility partner key detected.'
          : 'PROVIDER_NOT_CONFIGURED: Set CAR_RENTAL_API_KEY for live taxi and rental pricing.',
      },
      ferry: {
        status: ferryStatus,
        provider: 'Coastal & River Ferry Operators',
        message: 'PROVIDER_NOT_CONFIGURED: Live ferry operator API is not connected.',
      },
    },
    journeys,
    disclaimer:
      'Nearby transport hubs use verified reference coordinates. Live train/flight/bus/ferry timings and fares are NEVER invented — missing supplier APIs are labeled PROVIDER_NOT_CONFIGURED.',
    searchedAt: new Date().toISOString(),
  };

  // Persist route snapshot cleanly in Postgres (non-blocking)
  if (!params.skipDb && journeys.length > 0) {
    try {
      await db.insert(transportRoutes).values({
        routeKey: `${originLoc.slug}__${destLoc.slug}`,
        originLabel: originLoc.name,
        destinationLabel: destLoc.name,
        originHubKey: oRail?.id ?? oAir?.id ?? null,
        destinationHubKey: dRail?.id ?? dAir?.id ?? null,
        primaryMode: journeys.length > 1 ? 'multimodal' : journeys[0].primaryMode,
        segmentsJson: journeys.map((j) => ({ id: j.id, label: j.label, primaryMode: j.primaryMode, segments: j.segments })) as unknown as Array<Record<string, unknown>>,
        estimatedDistanceKm: straightLineDistanceKm !== null ? straightLineDistanceKm.toFixed(2) : null,
        status: journeys[0].providerStatus,
        providerSource: 'universal_hub_discovery_engine',
      });
    } catch (err) {
      logger.warn('Non-blocking transport route snapshot skipped', {
        error: err instanceof Error ? err.message : 'unknown',
      });
    }
  }

  return report;
}
