import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { friendlyMapsErrorMessage, isTransientMapsError } from '../lib/maps';

export type MapPlaceCategory =
  | 'destination'
  | 'hotel'
  | 'attraction'
  | 'restaurant'
  | 'airport'
  | 'itinerary';

export interface ResolvedMapStop {
  id: string;
  label: string;
  category: MapPlaceCategory;
  day?: number;
  sublabel?: string;
  costLabel?: string;
  address?: string;
  rating?: number | null;
  userRatingCount?: number | null;
  placeId?: string;
  googleMapsUri?: string;
  position: google.maps.LatLngLiteral;
}

export interface MapStopQueryInput {
  id: string;
  query: string;
  label: string;
  category: MapPlaceCategory;
  day?: number;
  sublabel?: string;
  costLabel?: string;
  /** Optional known coordinate used when Places API is temporarily unavailable */
  fallbackPosition?: google.maps.LatLngLiteral;
}

// Module-level session cache (avoids redundant Place.searchByText calls within the same tab)
const SESSION_PLACE_CACHE: Record<
  string,
  {
    position: google.maps.LatLngLiteral;
    address?: string;
    rating?: number | null;
    userRatingCount?: number | null;
    placeId?: string;
    googleMapsUri?: string;
  }
> = {};

function serializeStopsKey(stops: MapStopQueryInput[]): string {
  return stops.map((s) => `${s.id}:${s.query.trim().toLowerCase()}:${s.day ?? ''}`).join('|');
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function retryOnTransient<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= maxRetries || !isTransientMapsError(err)) {
        throw err;
      }
      const delay = 500 * Math.pow(2, attempt) + Math.floor(Math.random() * 150);
      attempt += 1;
      await waitMs(delay);
    }
  }
}

/**
 * Resolves place queries to real coordinates and details via Places API (New)
 * Place.searchByText. Zero hardcoded coordinates or LLM-sourced data.
 */
export function useResolvedStops(
  stops: MapStopQueryInput[],
  enabled = true
): {
  resolvedStops: ResolvedMapStop[];
  isLoading: boolean;
  error: string | null;
  retry: () => void;
} {
  const placesLib = useMapsLibrary('places');
  const [resolvedStops, setResolvedStops] = useState<ResolvedMapStop[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const stopsRef = useRef(stops);
  useEffect(() => {
    stopsRef.current = stops;
  });

  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: Promise<{ results: ResolvedMapStop[]; lastError: unknown }>;
  } | null>(null);

  const stopsKey = serializeStopsKey(stops);

  useEffect(() => {
    if (!enabled || !stopsKey || !placesLib) {
      if (!stopsKey) setResolvedStops([]);
      setIsLoading(false);
      return;
    }

    const requestKey = `${stopsKey}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    let activePromise: Promise<{ results: ResolvedMapStop[]; lastError: unknown }>;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      const currentStops = stopsRef.current.slice(0, 12);

      activePromise = (async () => {
        const results: ResolvedMapStop[] = [];
        let lastError: unknown = null;

        for (const item of currentStops) {
          const cacheKey = item.query.trim().toLowerCase();
          if (!cacheKey) continue;

          const cached = SESSION_PLACE_CACHE[cacheKey];
          if (cached) {
            results.push({
              id: item.id,
              label: item.label,
              category: item.category,
              day: item.day,
              sublabel: item.sublabel,
              costLabel: item.costLabel,
              ...cached,
            });
            continue;
          }

          try {
            const { places } = await retryOnTransient(
              () =>
                placesLib.Place.searchByText({
                  textQuery: item.query,
                  fields: [
                    'id',
                    'displayName',
                    'formattedAddress',
                    'location',
                    'rating',
                    'userRatingCount',
                    'googleMapsURI',
                  ],
                  maxResultCount: 1,
                  language: 'en',
                }),
              2
            );

            const first = places?.[0];
            if (first?.location) {
              const loc = first.location;
              const pos: google.maps.LatLngLiteral = {
                lat: typeof loc.lat === 'function' ? loc.lat() : (loc.lat as unknown as number),
                lng: typeof loc.lng === 'function' ? loc.lng() : (loc.lng as unknown as number),
              };
              const entry = {
                position: pos,
                address: first.formattedAddress ?? undefined,
                rating: first.rating ?? null,
                userRatingCount: first.userRatingCount ?? null,
                placeId: first.id ?? undefined,
                googleMapsUri: first.googleMapsURI ?? undefined,
              };
              SESSION_PLACE_CACHE[cacheKey] = entry;
              results.push({
                id: item.id,
                label: item.label,
                category: item.category,
                day: item.day,
                sublabel: item.sublabel,
                costLabel: item.costLabel,
                ...entry,
              });
            } else if (item.fallbackPosition) {
              results.push({
                id: item.id,
                label: item.label,
                category: item.category,
                day: item.day,
                sublabel: item.sublabel,
                costLabel: item.costLabel,
                position: item.fallbackPosition,
              });
            }
          } catch (stopErr) {
            lastError = stopErr;
            if (item.fallbackPosition) {
              results.push({
                id: item.id,
                label: item.label,
                category: item.category,
                day: item.day,
                sublabel: item.sublabel,
                costLabel: item.costLabel,
                position: item.fallbackPosition,
              });
            }
            if (isTransientMapsError(stopErr)) {
              console.warn(`Places API temporarily unavailable for "${item.label}".`, stopErr);
            } else {
              console.error('Place resolution error:', stopErr);
            }
          }
        }
        return { results, lastError };
      })();

      inFlightRef.current = {
        key: requestKey,
        promise: activePromise,
      };
    }

    setIsLoading(true);
    setError(null);

    activePromise
      .then(({ results, lastError }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedKeyRef.current = requestKey;
        setResolvedStops(results);
        setIsLoading(false);
        if (results.length === 0 && stopsRef.current.length > 0) {
          setError(
            lastError
              ? friendlyMapsErrorMessage(lastError, 'map locations')
              : 'No matching locations were returned by Google Maps for these stops.'
          );
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedKeyRef.current = requestKey;
        setIsLoading(false);
        setError(friendlyMapsErrorMessage(err, 'map locations'));
        if (isTransientMapsError(err)) {
          console.warn('Place resolution temporarily unavailable:', err);
        } else {
          console.error('Place resolution error:', err);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, placesLib, stopsKey, retryCount]);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    inFlightRef.current = null;
    setError(null);
    setRetryCount((c) => c + 1);
  }, []);

  return { resolvedStops, isLoading, error, retry };
}

/**
 * Fetches nearby places (attractions, hotels, restaurants) around a resolved
 * coordinate using Places API (New) Place.searchNearby.
 */
export function useNearbyPlaces(
  center: google.maps.LatLngLiteral | null,
  includedPrimaryTypes: string[],
  enabled = true,
  radiusMeters = 5000
): {
  places: ResolvedMapStop[];
  isLoading: boolean;
  error: string | null;
  retry: () => void;
} {
  const placesLib = useMapsLibrary('places');
  const [places, setPlaces] = useState<ResolvedMapStop[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const lastFetchedKeyRef = useRef<string | null>(null);
  const centerKey = center ? `${center.lat.toFixed(4)},${center.lng.toFixed(4)}` : '';
  const typesKey = includedPrimaryTypes.join(',');

  useEffect(() => {
    if (!enabled || !centerKey || !typesKey || !placesLib) {
      if (!enabled || !typesKey) setPlaces([]);
      setIsLoading(false);
      return;
    }

    const requestKey = `${centerKey}::${typesKey}::${radiusMeters}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    const [latStr, lngStr] = centerKey.split(',');
    const lat = Number(latStr);
    const lng = Number(lngStr);
    const primaryTypes = typesKey.split(',').filter(Boolean);

    let cancelled = false;
    setIsLoading(true);
    setError(null);

    retryOnTransient(
      () =>
        placesLib.Place.searchNearby({
          fields: [
            'id',
            'displayName',
            'formattedAddress',
            'location',
            'rating',
            'userRatingCount',
            'googleMapsURI',
            'primaryType',
          ],
          locationRestriction: {
            center: { lat, lng },
            radius: radiusMeters,
          },
          includedPrimaryTypes: primaryTypes,
          maxResultCount: 8,
          language: 'en',
        }),
      2
    )
      .then((res) => {
        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;
        const mapped: ResolvedMapStop[] = (res.places ?? [])
          .filter((p) => Boolean(p.location))
          .map((p, idx) => {
            const loc = p.location!;
            const category: MapPlaceCategory = primaryTypes.includes('restaurant')
              ? 'restaurant'
              : primaryTypes.includes('hotel') || primaryTypes.includes('lodging')
              ? 'hotel'
              : 'attraction';
            return {
              id: p.id || `nearby-${category}-${idx}`,
              label: p.displayName || 'Nearby Place',
              category,
              address: p.formattedAddress ?? undefined,
              sublabel: p.primaryType?.replace(/_/g, ' ') || category,
              rating: p.rating ?? null,
              userRatingCount: p.userRatingCount ?? null,
              placeId: p.id ?? undefined,
              googleMapsUri: p.googleMapsURI ?? undefined,
              position: {
                lat: typeof loc.lat === 'function' ? loc.lat() : (loc.lat as unknown as number),
                lng: typeof loc.lng === 'function' ? loc.lng() : (loc.lng as unknown as number),
              },
            };
          });
        setPlaces(mapped);
        setIsLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;
        setPlaces([]);
        setIsLoading(false);
        setError(friendlyMapsErrorMessage(err, 'nearby places'));
        if (isTransientMapsError(err)) {
          console.warn('Nearby search temporarily unavailable:', err);
        } else {
          console.error('Nearby search failed:', err);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, placesLib, centerKey, typesKey, radiusMeters, retryCount]);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setError(null);
    setRetryCount((c) => c + 1);
  }, []);

  return { places, isLoading, error, retry };
}
