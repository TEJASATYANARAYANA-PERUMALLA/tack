import { env } from '../config/env.ts';
import { logger } from '../utils/logger.ts';
import { logProviderCall } from '../providers/index.ts';

export type MapsErrorCode =
  | 'NOT_CONFIGURED'
  | 'QUOTA_EXCEEDED'
  | 'PERMISSION_DENIED'
  | 'INVALID_ARGUMENT'
  | 'UPSTREAM_ERROR';

export interface MapsServiceError {
  ok: false;
  code: MapsErrorCode;
  status: number;
  message: string;
}

export interface MapsServiceSuccess<T> {
  ok: true;
  data: T;
}

export type MapsServiceResult<T> = MapsServiceSuccess<T> | MapsServiceError;

export function isServerMapsConfigured(): boolean {
  return Boolean(env.providers.googleMapsApiKey);
}

function getServerMapsKey(): string {
  return env.providers.googleMapsApiKey;
}

export function mapUpstreamError(status: number, bodyText: string, action: string): MapsServiceError {
  let upstreamStatus = '';
  let upstreamMessage = '';
  try {
    const parsed = JSON.parse(bodyText) as { error?: { status?: string; message?: string } };
    upstreamStatus = parsed.error?.status ?? '';
    upstreamMessage = parsed.error?.message ?? '';
  } catch {
    // Non-JSON response
  }

  if (status === 429 || upstreamStatus === 'RESOURCE_EXHAUSTED') {
    return {
      ok: false,
      code: 'QUOTA_EXCEEDED',
      status: 429,
      message: 'Google Maps API quota exceeded. Please try again later or check your Cloud billing/quota limits.',
    };
  }
  if (status === 403 || upstreamStatus === 'PERMISSION_DENIED') {
    return {
      ok: false,
      code: 'PERMISSION_DENIED',
      status: 403,
      message: 'Google Maps API request was denied. Verify the server API key restrictions and enabled APIs.',
    };
  }
  if (status === 400 || upstreamStatus === 'INVALID_ARGUMENT') {
    return {
      ok: false,
      code: 'INVALID_ARGUMENT',
      status: 400,
      message: upstreamMessage || `Invalid request parameters for ${action}.`,
    };
  }
  return {
    ok: false,
    code: 'UPSTREAM_ERROR',
    status: 502,
    message: `Unable to reach Google Maps ${action} service right now.`,
  };
}

async function callGoogleMapsRest<T>(opts: {
  url: string;
  method: 'GET' | 'POST';
  action: string;
  fieldMask?: string;
  body?: unknown;
}): Promise<MapsServiceResult<T>> {
  const key = getServerMapsKey();
  if (!key) {
    return {
      ok: false,
      code: 'NOT_CONFIGURED',
      status: 503,
      message:
        'Optional GOOGLE_MAPS_SERVER_KEY is not configured. Free 3D Explorer (MapLibre GL JS + OpenFreeMap + OpenStreetMap) remains active without a key.',
    };
  }

  const startedAt = Date.now();
  const headers: Record<string, string> = {
    'X-Goog-Api-Key': key,
    'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
  };
  if (opts.fieldMask) headers['X-Goog-FieldMask'] = opts.fieldMask;
  if (opts.method === 'POST') headers['Content-Type'] = 'application/json';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    let response: Response;
    try {
      response = await fetch(opts.url, {
        method: opts.method,
        headers,
        body: opts.method === 'POST' ? JSON.stringify(opts.body ?? {}) : undefined,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    const text = await response.text();
    const latencyMs = Date.now() - startedAt;

    if (!response.ok) {
      const mapped = mapUpstreamError(response.status, text, opts.action);
      await logProviderCall({
        providerName: 'Google Maps Platform',
        category: 'Maps',
        action: opts.action,
        status: mapped.code === 'QUOTA_EXCEEDED' ? 'PROVIDER_UNAVAILABLE' : 'ERROR',
        latencyMs,
        errorCode: mapped.code,
      });
      return mapped;
    }

    await logProviderCall({
      providerName: 'Google Maps Platform',
      category: 'Maps',
      action: opts.action,
      status: 'OK',
      latencyMs,
    });

    return { ok: true, data: JSON.parse(text) as T };
  } catch (err) {
    logger.warn('Google Maps REST request failed', {
      action: opts.action,
      error: err instanceof Error ? err.message : 'unknown',
    });
    return {
      ok: false,
      code: 'UPSTREAM_ERROR',
      status: 502,
      message: `Network error while contacting Google Maps ${opts.action} service.`,
    };
  }
}

export function buildAutocompleteRequestBody(params: {
  input: string;
  sessionToken?: string;
  includedPrimaryTypes?: string[];
  regionCode?: string;
  languageCode?: string;
}): Record<string, unknown> {
  const normalizedRegion = params.regionCode?.trim().toUpperCase();
  return {
    input: params.input,
    ...(params.sessionToken ? { sessionToken: params.sessionToken } : {}),
    ...(params.includedPrimaryTypes?.length
      ? { includedPrimaryTypes: params.includedPrimaryTypes.slice(0, 5) }
      : {}),
    ...(normalizedRegion && normalizedRegion.length === 2
      ? { includedRegionCodes: [normalizedRegion], regionCode: normalizedRegion }
      : {}),
    languageCode: params.languageCode || 'en',
  };
}

export async function autocompletePlacesServer(params: {
  input: string;
  sessionToken?: string;
  includedPrimaryTypes?: string[];
  regionCode?: string;
  languageCode?: string;
}): Promise<MapsServiceResult<unknown>> {
  return callGoogleMapsRest({
    url: 'https://places.googleapis.com/v1/places:autocomplete',
    method: 'POST',
    action: 'places_autocomplete',
    body: buildAutocompleteRequestBody(params),
  });
}

export function buildTextSearchRequestBody(params: {
  textQuery: string;
  includedType?: string;
  maxResultCount?: number;
  languageCode?: string;
  regionCode?: string;
}): Record<string, unknown> {
  const normalizedRegion = params.regionCode?.trim().toUpperCase();
  return {
    textQuery: params.textQuery,
    maxResultCount: Math.min(Math.max(params.maxResultCount ?? 8, 1), 20),
    languageCode: params.languageCode || 'en',
    ...(normalizedRegion && normalizedRegion.length === 2
      ? { regionCode: normalizedRegion }
      : {}),
    ...(params.includedType ? { includedType: params.includedType } : {}),
  };
}

export async function searchPlacesTextServer(params: {
  textQuery: string;
  includedType?: string;
  maxResultCount?: number;
  languageCode?: string;
  regionCode?: string;
}): Promise<MapsServiceResult<unknown>> {
  return callGoogleMapsRest({
    url: 'https://places.googleapis.com/v1/places:searchText',
    method: 'POST',
    action: 'places_text_search',
    fieldMask:
      'places.id,places.displayName,places.formattedAddress,places.addressComponents,places.location,places.rating,places.userRatingCount,places.types,places.googleMapsUri,places.primaryTypeDisplayName',
    body: buildTextSearchRequestBody(params),
  });
}

export async function geocodeAddressServer(params: {
  address: string;
  languageCode?: string;
  regionCode?: string;
}): Promise<MapsServiceResult<unknown>> {
  const key = getServerMapsKey();
  if (!key) {
    return {
      ok: false,
      code: 'NOT_CONFIGURED',
      status: 503,
      message:
        'Optional GOOGLE_MAPS_SERVER_KEY is not configured. Free OpenStreetMap/OpenFreeMap map exploration works without a Google Maps key.',
    };
  }
  const qs = new URLSearchParams({
    address: params.address,
    language: params.languageCode || 'en',
    key,
  });
  if (params.regionCode && params.regionCode.trim().length === 2) {
    qs.set('region', params.regionCode.trim().toLowerCase());
  }
  try {
    const response = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${qs.toString()}`, {
      headers: { 'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio' },
    });
    const text = await response.text();
    if (!response.ok) {
      return mapUpstreamError(response.status, text, 'geocode');
    }
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch (err) {
    logger.warn('Google Maps Geocoding request failed', {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return {
      ok: false,
      code: 'UPSTREAM_ERROR',
      status: 502,
      message: 'Network error while contacting Google Geocoding service.',
    };
  }
}

export async function searchPlacesNearbyServer(params: {
  latitude: number;
  longitude: number;
  radiusMeters?: number;
  includedTypes?: string[];
  maxResultCount?: number;
}): Promise<MapsServiceResult<unknown>> {
  return callGoogleMapsRest({
    url: 'https://places.googleapis.com/v1/places:searchNearby',
    method: 'POST',
    action: 'places_nearby_search',
    fieldMask:
      'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.types,places.googleMapsUri,places.primaryTypeDisplayName',
    body: {
      includedTypes: params.includedTypes?.length
        ? params.includedTypes.slice(0, 10)
        : ['tourist_attraction'],
      maxResultCount: Math.min(Math.max(params.maxResultCount ?? 10, 1), 20),
      locationRestriction: {
        circle: {
          center: { latitude: params.latitude, longitude: params.longitude },
          radius: Math.min(Math.max(params.radiusMeters ?? 5000, 100), 50000),
        },
      },
      languageCode: 'en',
    },
  });
}

export async function getPlaceDetailsServer(
  placeId: string,
  sessionToken?: string
): Promise<MapsServiceResult<unknown>> {
  const qs = sessionToken ? `?sessionToken=${encodeURIComponent(sessionToken)}` : '';
  return callGoogleMapsRest({
    url: `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}${qs}`,
    method: 'GET',
    action: 'place_details',
    fieldMask:
      'id,displayName,formattedAddress,location,rating,userRatingCount,types,googleMapsUri,websiteUri,internationalPhoneNumber,regularOpeningHours.weekdayDescriptions,priceLevel,primaryTypeDisplayName',
  });
}

export type ServerRouteTravelMode = 'DRIVE' | 'WALK' | 'BICYCLE' | 'TWO_WHEELER' | 'TRANSIT';

export interface RouteWaypointInput {
  address?: string;
  placeId?: string;
  latitude?: number;
  longitude?: number;
}

function toRoutesWaypoint(wp: RouteWaypointInput): Record<string, unknown> {
  if (wp.placeId) return { placeId: wp.placeId };
  if (typeof wp.latitude === 'number' && typeof wp.longitude === 'number') {
    return {
      location: {
        latLng: { latitude: wp.latitude, longitude: wp.longitude },
      },
    };
  }
  return { address: wp.address ?? '' };
}

export async function computeRoutesServer(params: {
  origin: RouteWaypointInput;
  destination: RouteWaypointInput;
  intermediates?: RouteWaypointInput[];
  travelMode: ServerRouteTravelMode;
  computeAlternativeRoutes?: boolean;
}): Promise<MapsServiceResult<unknown>> {
  const isDriveOrTwoWheeler =
    params.travelMode === 'DRIVE' || params.travelMode === 'TWO_WHEELER';
  const body: Record<string, unknown> = {
    origin: toRoutesWaypoint(params.origin),
    destination: toRoutesWaypoint(params.destination),
    travelMode: params.travelMode,
    computeAlternativeRoutes:
      params.computeAlternativeRoutes ?? !params.intermediates?.length,
    languageCode: 'en-US',
    units: 'METRIC',
  };

  if (params.intermediates?.length && params.travelMode !== 'TRANSIT') {
    body['intermediates'] = params.intermediates.slice(0, 20).map(toRoutesWaypoint);
  }
  if (isDriveOrTwoWheeler) {
    body['routingPreference'] = 'TRAFFIC_AWARE';
    body['extraComputations'] = ['TRAFFIC_ON_POLYLINE'];
  }

  return callGoogleMapsRest({
    url: 'https://routes.googleapis.com/directions/v2:computeRoutes',
    method: 'POST',
    action: 'routes_compute',
    fieldMask:
      'routes.duration,routes.staticDuration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.routeLabels,routes.description,routes.warnings,routes.viewport,routes.travelAdvisory,routes.legs.distanceMeters,routes.legs.duration,routes.legs.staticDuration,routes.legs.travelAdvisory',
    body,
  });
}

export function isBrowserMapsConfigured(): boolean {
  return Boolean(env.providers.googleMapsBrowserKey);
}

export function getMapsProviderExplicitStatus(): {
  server: 'CONFIGURED_NOT_TESTED' | 'MISSING_CREDENTIALS';
  browser: 'CONFIGURED_NOT_TESTED' | 'MISSING_CREDENTIALS';
  apis: Array<{ api: string; status: 'CONFIGURED_NOT_TESTED' | 'MISSING_CREDENTIALS'; keyScope: 'server' | 'browser' }>;
} {
  const serverStatus = isServerMapsConfigured() ? 'CONFIGURED_NOT_TESTED' : 'MISSING_CREDENTIALS';
  const browserStatus = isBrowserMapsConfigured() ? 'CONFIGURED_NOT_TESTED' : 'MISSING_CREDENTIALS';
  return {
    server: serverStatus,
    browser: browserStatus,
    apis: [
      { api: 'Maps JavaScript API', status: browserStatus, keyScope: 'browser' },
      { api: 'Maps Embed API', status: browserStatus, keyScope: 'browser' },
      { api: 'Places API (New)', status: serverStatus, keyScope: 'server' },
      { api: 'Routes API', status: serverStatus, keyScope: 'server' },
      { api: 'Geocoding API', status: serverStatus, keyScope: 'server' },
      { api: 'Weather API', status: serverStatus, keyScope: 'server' },
    ],
  };
}

export function buildSafeMapsEmbedUrl(params: {
  query?: string;
  placeId?: string;
  mapType?: 'roadmap' | 'satellite';
}): { ok: boolean; embedUrl: string | null; status: 'CONFIGURED_NOT_TESTED' | 'MISSING_CREDENTIALS' | 'INVALID_ARGUMENT'; message: string } {
  const key = env.providers.googleMapsBrowserKey;
  if (!key) {
    return {
      ok: false,
      embedUrl: null,
      status: 'MISSING_CREDENTIALS',
      message: 'Optional VITE_GOOGLE_MAPS_API_KEY is not configured. Free 3D Explorer works without a Google Maps key.',
    };
  }
  const cleanPlaceId = params.placeId?.trim() ?? '';
  const cleanQuery = params.query?.trim() ?? '';
  if (!cleanPlaceId && !cleanQuery) {
    return {
      ok: false,
      embedUrl: null,
      status: 'INVALID_ARGUMENT',
      message: 'Provide a destination query or placeId.',
    };
  }
  const url = new URL('https://www.google.com/maps/embed/v1/place');
  url.searchParams.set('key', key);
  if (cleanPlaceId && /^[A-Za-z0-9_-]{8,160}$/.test(cleanPlaceId)) {
    url.searchParams.set('q', `place_id:${cleanPlaceId}`);
  } else {
    url.searchParams.set('q', cleanQuery.slice(0, 180));
  }
  if (params.mapType === 'satellite') {
    url.searchParams.set('maptype', 'satellite');
  }
  return {
    ok: true,
    embedUrl: url.toString(),
    status: 'CONFIGURED_NOT_TESTED',
    message: 'Google Maps Embed URL generated.',
  };
}

