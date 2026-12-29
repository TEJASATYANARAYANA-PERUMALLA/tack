export const GOOGLE_MAPS_API_KEY: string =
  (import.meta.env?.['VITE_GOOGLE_MAPS_API_KEY'] as string | undefined)?.trim() ?? '';

export const GOOGLE_MAPS_MAP_ID = 'DEMO_MAP_ID';

export const GOOGLE_MAPS_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

export const hasGoogleMapsKey = Boolean(GOOGLE_MAPS_API_KEY);

// Broad geographic center used only before live Google Maps results resolve
export const DEFAULT_MAP_CENTER: google.maps.LatLngLiteral = {
  lat: 20.5937,
  lng: 78.9629,
};

export function isQuotaError(err: unknown): boolean {
  if (!err) return false;
  const text =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'object'
      ? JSON.stringify(err)
      : String(err);
  return /RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|OverQuotaMapError|QuotaExceededError|\b429\b/i.test(
    text
  );
}

export function isAuthOrKeyError(err: unknown): boolean {
  if (!err) return false;
  const text = err instanceof Error ? err.message : String(err);
  return /PERMISSION_DENIED|ApiNotActivatedMapError|InvalidKeyMapError|RefererNotAllowedMapError|REQUEST_DENIED|\b403\b/i.test(
    text
  );
}

export function emitQuotaExceeded(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

export function formatDistanceMeters(meters?: number | null): string {
  if (!meters || meters <= 0) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(meters >= 10000 ? 0 : 1)} km`;
}

export function formatDurationMillis(millis?: number | null): string {
  if (!millis || millis <= 0) return '—';
  const totalMinutes = Math.round(millis / 60000);
  if (totalMinutes < 60) return `${Math.max(1, totalMinutes)} min`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours} hr ${mins} min` : `${hours} hr`;
}

export function isTransientMapsError(err: unknown): boolean {
  if (!err) return false;
  const text =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'object'
      ? JSON.stringify(err)
      : String(err);
  return /\bUNAVAILABLE\b|\bINTERNAL\b|\bDEADLINE_EXCEEDED\b|currently unavailable|\b503\b|\b502\b|\b504\b/i.test(
    text
  );
}

export function friendlyMapsErrorMessage(err: unknown, context = 'map data'): string {
  if (isQuotaError(err)) {
    emitQuotaExceeded();
    return `Google Maps quota reached while loading ${context}. Please try again later.`;
  }
  if (isAuthOrKeyError(err)) {
    return `Unable to access Google Maps for ${context}. Verify API key restrictions and enabled APIs.`;
  }
  if (isTransientMapsError(err)) {
    return `Google Maps ${context} service is temporarily unavailable. Please retry in a moment.`;
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (/ZERO_RESULTS|no route/i.test(msg)) {
    return `No matching ${context} found for this selection.`;
  }
  return `Unable to load ${context}. Please check your network and retry.`;
}
