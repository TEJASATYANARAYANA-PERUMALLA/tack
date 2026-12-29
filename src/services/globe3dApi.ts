import { getIdTokenOptional } from '../lib/firebase';
import type { GlobePlace } from '../utils/globeExplorer';
import type {
  ComputedRouteDTO,
  Map3DPreferences,
  MapAssistantResponseDTO,
  MapTravelMode,
  PublicMapConfigDTO,
  SavedMapPlaceDTO,
} from '../utils/map3dTypes';

async function requestJson<T>(
  path: string,
  options: RequestInit & { requireAuth?: boolean } = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const token = await getIdTokenOptional();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  } else if (options.requireAuth) {
    throw new Error('Sign in to sync your 3D map preferences and saved places.');
  }

  const res = await fetch(path, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;
  if (!res.ok) {
    const msg =
      (data && typeof data.error === 'string' && data.error) ||
      `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export const globe3dApi = {
  getConfig: () => requestJson<PublicMapConfigDTO>('/api/maps/config'),

  searchDestinations: (q: string, limit = 10, signal?: AbortSignal) =>
    requestJson<{
      query: string;
      count: number;
      results: Array<GlobePlace & { providerCode?: string }>;
      providersUsed: string[];
      cacheHit: boolean;
      warning: string | null;
    }>(`/api/maps/destination-search?q=${encodeURIComponent(q)}&limit=${limit}`, { signal }),

  getPlacesNearby: (lat: number, lng: number, radiusKm = 25, limit = 25) =>
    requestJson<{
      provider: string;
      mode: string;
      radiusKm: number;
      places: Array<GlobePlace & { distanceKm?: number }>;
    }>(
      `/api/maps/places?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}&radiusKm=${radiusKm}&limit=${limit}`
    ),

  computeRoute: (params: {
    originLat: number;
    originLng: number;
    destLat: number;
    destLng: number;
    originName?: string;
    destName?: string;
    mode: MapTravelMode;
    alternatives?: boolean;
  }) => {
    const qs = new URLSearchParams({
      originLat: String(params.originLat),
      originLng: String(params.originLng),
      destLat: String(params.destLat),
      destLng: String(params.destLng),
      mode: params.mode,
    });
    if (params.originName) qs.set('originName', params.originName);
    if (params.destName) qs.set('destName', params.destName);
    const endpoint = params.alternatives ? '/api/maps/route-alternatives' : '/api/maps/route';
    return requestJson<{
      status: string;
      provider: string;
      providerName?: string;
      isPublicDemo: boolean;
      policyNote?: string;
      cacheHit?: boolean;
      isRoadRouted: boolean;
      warning?: string;
      routes: ComputedRouteDTO[];
    }>(`${endpoint}?${qs.toString()}`);
  },

  getPreferences: () =>
    requestJson<{ preferences: Map3DPreferences; isDefault: boolean }>(
      '/api/maps/preferences',
      { requireAuth: true }
    ),

  savePreferences: (patch: Partial<Map3DPreferences>) =>
    requestJson<{ preferences: Map3DPreferences }>('/api/maps/preferences', {
      method: 'PUT',
      requireAuth: true,
      body: JSON.stringify(patch),
    }),

  getSavedPlaces: () =>
    requestJson<{ places: SavedMapPlaceDTO[] }>('/api/maps/saved-places', {
      requireAuth: true,
    }),

  saveMapPlace: (place: GlobePlace, notes = '') =>
    requestJson<{ place: SavedMapPlaceDTO }>('/api/maps/saved-places', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({
        placeKey: place.id,
        name: place.name,
        subtitle: place.subtitle ?? '',
        city: place.city ?? '',
        region: place.region ?? '',
        country: place.country ?? '',
        category: place.category,
        lat: place.lat,
        lng: place.lng,
        notes,
        sourceName: place.sourceName,
        sourceUrl: place.sourceUrl ?? '',
        detailRoute: place.detailRoute ?? '',
      }),
    }),

  deleteSavedPlace: (id: string) =>
    requestJson<{ deleted: boolean; id: string }>(
      `/api/maps/saved-places/${encodeURIComponent(id)}`,
      { method: 'DELETE', requireAuth: true }
    ),

  recordRecentSearch: (queryText: string, place?: GlobePlace) =>
    requestJson<{ search: { id: string } }>('/api/maps/recent-searches', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({
        queryText,
        selectedPlaceKey: place?.id,
        selectedName: place?.name,
        country: place?.country,
      }),
    }),

  getTripRoute: (tripId: string, mode: MapTravelMode = 'driving') =>
    requestJson<{
      tripId: string;
      isRoadRouted: boolean;
      status: string;
      provider?: string;
      isPublicDemo?: boolean;
      warning?: string;
      routes: ComputedRouteDTO[];
    }>(`/api/maps/trips/${encodeURIComponent(tripId)}/route?mode=${mode}`, {
      requireAuth: true,
    }),

  askAssistant: (payload: {
    message: string;
    activeCenter?: { lat: number; lng: number; name?: string } | null;
  }) =>
    requestJson<MapAssistantResponseDTO>('/api/maps/assistant', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
