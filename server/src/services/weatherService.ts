/**
 * TripMate AI Weather & Geocoding Service
 *
 * Primary Provider: Google Maps Platform Weather API (server-side proxy only)
 *   - Current: https://weather.googleapis.com/v1/currentConditions:lookup
 *   - Hourly:  https://weather.googleapis.com/v1/forecast/hours:lookup
 *   - Daily:   https://weather.googleapis.com/v1/forecast/days:lookup
 *   - Geocode: https://maps.googleapis.com/maps/api/geocode/json
 *   Uses GOOGLE_MAPS_SERVER_KEY / GOOGLE_MAPS_SERVER_API_KEY (never exposed to browser).
 *
 * Honest Fallback Provider: Open-Meteo (used only when no Google Maps server key
 * is configured or when Google Weather API is unavailable/unenabled/quota-limited
 * in `auto` mode). The response ALWAYS reports the exact live `provider` and
 * `fallbackActive` / `fallbackReason` so the UI never mislabels fallback data.
 */

import { env } from '../config/env.ts';

export const GOOGLE_WEATHER_BASE_URL = 'https://weather.googleapis.com/v1';
export const GOOGLE_GEOCODE_URL = 'https://maps.googleapis.com/maps/api/geocode/json';
export const GOOGLE_MAPS_ATTRIBUTION_HEADER = 'X-Goog-Maps-Solution-ID';
export const GOOGLE_MAPS_SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';
export const GOOGLE_WEATHER_ATTRIBUTION_URL =
  'https://developers.google.com/maps/documentation/weather?utm_campaign=gmp_mcp_codeassist_v1_aistudio';

export const OPEN_METEO_FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
export const OPEN_METEO_GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';

const FORECAST_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes for fresher live accuracy
const GEOCODE_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_CACHE_ENTRIES = 500;
const UPSTREAM_TIMEOUT_MS = 9000;

export type WeatherProviderId = 'google-weather' | 'open-meteo';
export type WeatherProviderPreference = 'auto' | 'google' | 'open-meteo';

export type WeatherCategory =
  | 'clear'
  | 'partly_cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'freezing_rain'
  | 'snow'
  | 'showers'
  | 'thunderstorm'
  | 'unknown';

export interface WeatherCondition {
  code: number;
  label: string;
  category: WeatherCategory;
  type?: string;
  iconUrl?: string | null;
  iconDarkUrl?: string | null;
}

export interface WeatherLocationResult {
  id: number | string;
  name: string;
  latitude: number;
  longitude: number;
  country: string;
  countryCode: string;
  admin1?: string;
  timezone: string;
  population?: number;
  source?: WeatherProviderId;
}

export interface WeatherCurrent {
  time: string;
  temperatureC: number;
  feelsLikeC: number;
  humidityPct: number;
  windSpeedKmh: number;
  windGustKmh: number | null;
  windDirectionCardinal: string | null;
  precipitationMm: number;
  precipitationProbabilityPct: number | null;
  thunderstormProbabilityPct: number | null;
  uvIndex: number | null;
  dewPointC: number | null;
  visibilityKm: number | null;
  cloudCoverPct: number | null;
  pressureHpa: number | null;
  weatherCode: number;
  isDay: boolean;
  condition: WeatherCondition;
}

export interface WeatherDayPart {
  condition: WeatherCondition;
  humidityPct: number | null;
  uvIndex: number | null;
  precipitationProbabilityPct: number | null;
  precipitationMm: number | null;
  windSpeedKmh: number | null;
  windGustKmh: number | null;
  windDirectionCardinal: string | null;
  cloudCoverPct: number | null;
  thunderstormProbabilityPct: number | null;
}

export interface WeatherAlert {
  alertId: string;
  title: string;
  eventType: string | null;
  areaName: string | null;
  severity: string | null;
  urgency: string | null;
  certainty: string | null;
  description: string | null;
  instructions: string[];
  startTime: string | null;
  expirationTime: string | null;
  publisher: string | null;
  authorityUri: string | null;
}

export interface WeatherHistorySummary {
  temperatureChangeC: number | null;
  maxTemperatureC: number | null;
  minTemperatureC: number | null;
  precipitationMm: number | null;
}

export interface WeatherHourlyPoint {
  time: string;
  temperatureC: number;
  feelsLikeC: number;
  humidityPct: number;
  precipitationProbabilityPct: number | null;
  precipitationMm: number;
  windSpeedKmh: number;
  uvIndex: number | null;
  cloudCoverPct: number | null;
  dewPointC: number | null;
  weatherCode: number;
  isDay: boolean;
  condition: WeatherCondition;
}

export interface WeatherDailyPoint {
  date: string;
  tempMaxC: number;
  tempMinC: number;
  feelsLikeMaxC: number | null;
  feelsLikeMinC: number | null;
  precipitationSumMm: number;
  precipitationProbabilityMaxPct: number | null;
  windSpeedMaxKmh: number;
  uvIndexMax: number | null;
  sunrise: string | null;
  sunset: string | null;
  moonPhase: string | null;
  daytime: WeatherDayPart | null;
  nighttime: WeatherDayPart | null;
  weatherCode: number;
  condition: WeatherCondition;
}

export interface WeatherForecastResponse {
  provider: WeatherProviderId;
  configuredProvider: WeatherProviderId;
  accuracyTier: 'hyperlocal-google' | 'model-open-meteo';
  fallbackActive: boolean;
  fallbackReason?: string;
  billingRequired: boolean;
  apiKeyRequired: boolean;
  attribution: string;
  attributionUrl: string;
  location: {
    name: string;
    country: string;
    admin1?: string;
    latitude: number;
    longitude: number;
    timezone: string;
    timezoneAbbreviation: string;
    utcOffsetSeconds: number;
    elevationM: number | null;
  };
  localTimeFormatted: string;
  localDateFormatted: string;
  current: WeatherCurrent;
  history24h: WeatherHistorySummary | null;
  alerts: WeatherAlert[];
  hourly: WeatherHourlyPoint[];
  daily: WeatherDailyPoint[];
  fetchedAt: string;
  cached: boolean;
  cacheTtlSeconds: number;
}

export interface WeatherProviderStatus {
  googleWeatherConfigured: boolean;
  googleGeocodingConfigured: boolean;
  activePrimaryProvider: WeatherProviderId;
  note: string;
}

export class WeatherServiceError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 502, code = 'WEATHER_UPSTREAM_ERROR') {
    super(message);
    this.name = 'WeatherServiceError';
    this.status = status;
    this.code = code;
  }
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const forecastCache = new Map<string, CacheEntry<WeatherForecastResponse>>();
const geocodeCache = new Map<string, CacheEntry<WeatherLocationResult[]>>();

function getGoogleServerKey(): string {
  return (env.providers.googleMapsApiKey || env.providers.googleMapsBrowserKey).trim();
}

export function isGoogleWeatherConfigured(): boolean {
  return getGoogleServerKey().length > 0;
}

export function getWeatherProviderStatus(): WeatherProviderStatus {
  const configured = isGoogleWeatherConfigured();
  return {
    googleWeatherConfigured: configured,
    googleGeocodingConfigured: configured,
    activePrimaryProvider: configured ? 'google-weather' : 'open-meteo',
    note: configured
      ? 'Google Maps Platform Weather API is configured and active for live destination forecasts.'
      : 'Live forecasts are currently served via Open-Meteo while Google Weather API credentials finish provisioning.',
  };
}

function getCached<T>(map: Map<string, CacheEntry<T>>, key: string): T | null {
  const entry = map.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    map.delete(key);
    return null;
  }
  return entry.value;
}

function setCached<T>(map: Map<string, CacheEntry<T>>, key: string, value: T, ttlMs: number): void {
  if (map.size >= MAX_CACHE_ENTRIES) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) {
      map.delete(firstKey);
    }
  }
  map.set(key, { value, expiresAt: Date.now() + ttlMs });
}

export function clearWeatherCachesForTests(): void {
  forecastCache.clear();
  geocodeCache.clear();
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function sanitizeGoogleIconBaseUri(raw: unknown): { iconUrl: string | null; iconDarkUrl: string | null } {
  if (typeof raw !== 'string') return { iconUrl: null, iconDarkUrl: null };
  const trimmed = raw.trim();
  if (!trimmed.startsWith('https://maps.gstatic.com/weather/')) {
    return { iconUrl: null, iconDarkUrl: null };
  }
  // Avoid displaying placeholder "not_available" graphic when region lacks an icon
  if (trimmed.endsWith('/not_available')) {
    return { iconUrl: null, iconDarkUrl: null };
  }
  const cleanBase = trimmed.replace(/\.(svg|png)$/i, '');
  return {
    iconUrl: `${cleanBase}.svg`,
    iconDarkUrl: `${cleanBase}_dark.svg`,
  };
}

function formatCardinalShort(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const map: Record<string, string> = {
    NORTH: 'N',
    NORTH_NORTHEAST: 'NNE',
    NORTHEAST: 'NE',
    EAST_NORTHEAST: 'ENE',
    EAST: 'E',
    EAST_SOUTHEAST: 'ESE',
    SOUTHEAST: 'SE',
    SOUTH_SOUTHEAST: 'SSE',
    SOUTH: 'S',
    SOUTH_SOUTHWEST: 'SSW',
    SOUTHWEST: 'SW',
    WEST_SOUTHWEST: 'WSW',
    WEST: 'W',
    WEST_NORTHWEST: 'WNW',
    NORTHWEST: 'NW',
    NORTH_NORTHWEST: 'NNW',
  };
  return map[raw.toUpperCase()] ?? raw.replace(/_/g, ' ');
}

function extractUtcOffsetSeconds(timezone: string, now: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      timeZoneName: 'longOffset',
    }).formatToParts(now);
    const offsetStr = parts.find((p) => p.type === 'timeZoneName')?.value ?? '';
    const m = offsetStr.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
    if (!m) return 0;
    const sign = m[1] === '-' ? -1 : 1;
    const hours = Number(m[2] ?? 0);
    const mins = Number(m[3] ?? 0);
    return sign * (hours * 3600 + mins * 60);
  } catch {
    return 0;
  }
}

function extractTimezoneAbbreviation(timezone: string, now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      timeZoneName: 'short',
    }).formatToParts(now);
    return parts.find((p) => p.type === 'timeZoneName')?.value || timezone;
  } catch {
    return timezone;
  }
}

/**
 * Maps Google Maps Platform Weather API WeatherCondition.type enums to our UI icon categories.
 */
export function describeGoogleConditionType(
  rawType: string | undefined,
  descriptionText?: string,
  iconBaseUri?: unknown
): WeatherCondition {
  const type = (rawType || 'TYPE_UNSPECIFIED').toUpperCase();
  let category: WeatherCategory = 'unknown';
  let code = -1;
  let fallbackLabel = 'Conditions unavailable';

  switch (type) {
    case 'CLEAR':
      category = 'clear';
      code = 0;
      fallbackLabel = 'Clear sky';
      break;
    case 'MOSTLY_CLEAR':
    case 'PARTLY_CLOUDY':
    case 'MOSTLY_CLOUDY':
      category = 'partly_cloudy';
      code = type === 'MOSTLY_CLEAR' ? 1 : 2;
      fallbackLabel =
        type === 'MOSTLY_CLEAR' ? 'Mostly clear' : type === 'MOSTLY_CLOUDY' ? 'Mostly cloudy' : 'Partly cloudy';
      break;
    case 'CLOUDY':
    case 'WINDY':
      category = 'cloudy';
      code = 3;
      fallbackLabel = type === 'WINDY' ? 'Windy' : 'Cloudy';
      break;
    case 'FOG':
    case 'MIST':
    case 'HAZE':
    case 'DUST':
    case 'SMOKE':
      category = 'fog';
      code = 45;
      fallbackLabel = type.charAt(0) + type.slice(1).toLowerCase();
      break;
    case 'DRIZZLE':
    case 'LIGHT_DRIZZLE':
    case 'FREEZING_DRIZZLE':
      category = type === 'FREEZING_DRIZZLE' ? 'freezing_rain' : 'drizzle';
      code = 51;
      fallbackLabel = 'Drizzle';
      break;
    case 'LIGHT_RAIN_SHOWERS':
    case 'CHANCE_OF_SHOWERS':
    case 'SCATTERED_SHOWERS':
    case 'RAIN_SHOWERS':
    case 'HEAVY_RAIN_SHOWERS':
      category = 'showers';
      code = 80;
      fallbackLabel = 'Rain showers';
      break;
    case 'LIGHT_RAIN':
    case 'LIGHT_TO_MODERATE_RAIN':
    case 'MODERATE_TO_HEAVY_RAIN':
    case 'RAIN':
    case 'HEAVY_RAIN':
    case 'RAIN_PERIODICALLY_HEAVY':
    case 'WIND_AND_RAIN':
      category = 'rain';
      code = type.includes('HEAVY') ? 65 : 61;
      fallbackLabel = type.includes('HEAVY') ? 'Heavy rain' : 'Rain';
      break;
    case 'FREEZING_RAIN':
    case 'SLEET':
    case 'ICE_PELLETS':
      category = 'freezing_rain';
      code = 66;
      fallbackLabel = 'Freezing rain';
      break;
    case 'LIGHT_SNOW_SHOWERS':
    case 'CHANCE_OF_SNOW_SHOWERS':
    case 'SCATTERED_SNOW_SHOWERS':
    case 'SNOW_SHOWERS':
    case 'HEAVY_SNOW_SHOWERS':
    case 'LIGHT_TO_MODERATE_SNOW':
    case 'MODERATE_TO_HEAVY_SNOW':
    case 'SNOW':
    case 'LIGHT_SNOW':
    case 'HEAVY_SNOW':
    case 'SNOWSTORM':
    case 'SNOW_PERIODICALLY_HEAVY':
    case 'HEAVY_SNOW_STORM':
    case 'BLOWING_SNOW':
    case 'RAIN_AND_SNOW':
      category = 'snow';
      code = 73;
      fallbackLabel = 'Snow';
      break;
    case 'HAIL':
    case 'HAIL_SHOWERS':
    case 'THUNDERSTORM':
    case 'THUNDERSHOWER':
    case 'LIGHT_THUNDERSTORM_RAIN':
    case 'SCATTERED_THUNDERSTORMS':
    case 'HEAVY_THUNDERSTORM':
      category = 'thunderstorm';
      code = 95;
      fallbackLabel = 'Thunderstorm';
      break;
    default: {
      const text = (descriptionText || '').toLowerCase();
      if (text.includes('thunder')) {
        category = 'thunderstorm';
        code = 95;
      } else if (text.includes('snow') || text.includes('flurr')) {
        category = 'snow';
        code = 71;
      } else if (text.includes('shower')) {
        category = 'showers';
        code = 80;
      } else if (text.includes('drizzle')) {
        category = 'drizzle';
        code = 51;
      } else if (text.includes('rain')) {
        category = 'rain';
        code = 61;
      } else if (text.includes('fog') || text.includes('haze') || text.includes('mist')) {
        category = 'fog';
        code = 45;
      } else if (text.includes('partly') || text.includes('mostly clear') || text.includes('mostly sunny')) {
        category = 'partly_cloudy';
        code = 2;
      } else if (text.includes('cloud') || text.includes('overcast')) {
        category = 'cloudy';
        code = 3;
      } else if (text.includes('sun') || text.includes('clear')) {
        category = 'clear';
        code = 0;
      }
    }
  }

  const icons = sanitizeGoogleIconBaseUri(iconBaseUri);
  return {
    code,
    label: descriptionText?.trim() || fallbackLabel,
    category,
    type,
    iconUrl: icons.iconUrl,
    iconDarkUrl: icons.iconDarkUrl,
  };
}

/**
 * Maps official WMO Weather interpretation codes (Open-Meteo fallback) to human labels & icon categories.
 */
export function describeWmoCode(code: number): WeatherCondition {
  switch (code) {
    case 0:
      return { code, label: 'Clear sky', category: 'clear' };
    case 1:
      return { code, label: 'Mainly clear', category: 'partly_cloudy' };
    case 2:
      return { code, label: 'Partly cloudy', category: 'partly_cloudy' };
    case 3:
      return { code, label: 'Overcast', category: 'cloudy' };
    case 45:
      return { code, label: 'Fog', category: 'fog' };
    case 48:
      return { code, label: 'Depositing rime fog', category: 'fog' };
    case 51:
      return { code, label: 'Light drizzle', category: 'drizzle' };
    case 53:
      return { code, label: 'Moderate drizzle', category: 'drizzle' };
    case 55:
      return { code, label: 'Dense drizzle', category: 'drizzle' };
    case 56:
    case 57:
      return { code, label: 'Freezing drizzle', category: 'freezing_rain' };
    case 61:
      return { code, label: 'Slight rain', category: 'rain' };
    case 63:
      return { code, label: 'Moderate rain', category: 'rain' };
    case 65:
      return { code, label: 'Heavy rain', category: 'rain' };
    case 66:
    case 67:
      return { code, label: 'Freezing rain', category: 'freezing_rain' };
    case 71:
      return { code, label: 'Slight snowfall', category: 'snow' };
    case 73:
      return { code, label: 'Moderate snowfall', category: 'snow' };
    case 75:
      return { code, label: 'Heavy snowfall', category: 'snow' };
    case 77:
      return { code, label: 'Snow grains', category: 'snow' };
    case 80:
      return { code, label: 'Slight rain showers', category: 'showers' };
    case 81:
      return { code, label: 'Moderate rain showers', category: 'showers' };
    case 82:
      return { code, label: 'Violent rain showers', category: 'showers' };
    case 85:
    case 86:
      return { code, label: 'Snow showers', category: 'snow' };
    case 95:
      return { code, label: 'Thunderstorm', category: 'thunderstorm' };
    case 96:
    case 99:
      return { code, label: 'Thunderstorm with hail', category: 'thunderstorm' };
    default:
      return { code, label: 'Conditions unavailable', category: 'unknown' };
  }
}

export function formatLocalDateTime(
  timezone: string,
  now: Date = new Date()
): {
  localDateFormatted: string;
  localTimeFormatted: string;
} {
  try {
    const localDateFormatted = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(now);
    const localTimeFormatted = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(now);
    return { localDateFormatted, localTimeFormatted };
  } catch {
    return {
      localDateFormatted: now.toISOString().slice(0, 10),
      localTimeFormatted: now.toISOString().slice(11, 16) + ' UTC',
    };
  }
}

function formatUtcIsoToLocalHHMM(isoUtc: unknown, timezone: string): string | null {
  if (typeof isoUtc !== 'string' || !isoUtc) return null;
  const parsed = new Date(isoUtc);
  if (Number.isNaN(parsed.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(parsed);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
    return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
  } catch {
    return isoUtc.slice(0, 16);
  }
}

function formatGoogleDisplayDateTime(rec: Record<string, unknown> | undefined): string {
  if (!rec) return '';
  const year = asNumber(rec['year'], 0);
  const month = String(asNumber(rec['month'], 1)).padStart(2, '0');
  const day = String(asNumber(rec['day'], 1)).padStart(2, '0');
  const hours = String(asNumber(rec['hours'], 0)).padStart(2, '0');
  const minutes = String(asNumber(rec['minutes'], 0)).padStart(2, '0');
  if (!year) return '';
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function formatGoogleDisplayDate(rec: Record<string, unknown> | undefined): string {
  if (!rec) return '';
  const year = asNumber(rec['year'], 0);
  const month = String(asNumber(rec['month'], 1)).padStart(2, '0');
  const day = String(asNumber(rec['day'], 1)).padStart(2, '0');
  if (!year) return '';
  return `${year}-${month}-${day}`;
}

function extractTemperatureDegrees(obj: unknown): number | null {
  if (!obj || typeof obj !== 'object') return null;
  const deg = (obj as Record<string, unknown>)['degrees'];
  return asNullableNumber(deg);
}

function extractSpeedValue(obj: unknown): number | null {
  if (!obj || typeof obj !== 'object') return null;
  const val = (obj as Record<string, unknown>)['value'];
  return asNullableNumber(val);
}

export function mapGoogleWeatherError(status: number, bodyText: string): WeatherServiceError {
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
    return new WeatherServiceError(
      'Google Weather API quota exceeded. Please try again later or check your Cloud billing/quota limits.',
      429,
      'GOOGLE_WEATHER_QUOTA_EXCEEDED'
    );
  }
  if (status === 403 || upstreamStatus === 'PERMISSION_DENIED') {
    const hint = upstreamMessage.toLowerCase().includes('not been used') ||
      upstreamMessage.toLowerCase().includes('disabled')
      ? 'Google Weather API is not enabled on the configured Google Cloud project. Enable Weather API in Google Cloud Console.'
      : 'Google Weather API request was denied for the configured key.';
    return new WeatherServiceError(hint, 403, 'GOOGLE_WEATHER_PERMISSION_DENIED');
  }
  if (status === 400 || upstreamStatus === 'INVALID_ARGUMENT') {
    return new WeatherServiceError(
      upstreamMessage || 'Invalid coordinates for Google Weather API.',
      400,
      'GOOGLE_WEATHER_INVALID_ARGUMENT'
    );
  }
  return new WeatherServiceError(
    `Google Weather API returned HTTP ${status}. Please try again shortly.`,
    502,
    'GOOGLE_WEATHER_UPSTREAM_ERROR'
  );
}

function safeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return null;
}

function normalizeGoogleDayPart(part: Record<string, unknown> | undefined): WeatherDayPart | null {
  if (!part) return null;
  const condObj = part['weatherCondition'] as Record<string, unknown> | undefined;
  const desc = (condObj?.['description'] as { text?: string } | undefined)?.text;
  const precip = part['precipitation'] as Record<string, unknown> | undefined;
  const wind = part['wind'] as Record<string, unknown> | undefined;
  const windSpeed = extractSpeedValue(wind?.['speed']);
  const windGust = extractSpeedValue(wind?.['gust']);
  const qpf = asNullableNumber((precip?.['qpf'] as Record<string, unknown> | undefined)?.['quantity']);
  return {
    condition: describeGoogleConditionType(
      typeof condObj?.['type'] === 'string' ? condObj['type'] : undefined,
      desc,
      condObj?.['iconBaseUri']
    ),
    humidityPct: asNullableNumber(part['relativeHumidity']),
    uvIndex: asNullableNumber(part['uvIndex']),
    precipitationProbabilityPct: asNullableNumber(
      (precip?.['probability'] as Record<string, unknown> | undefined)?.['percent']
    ),
    precipitationMm: qpf !== null ? round1(qpf) : null,
    windSpeedKmh: windSpeed !== null ? round1(windSpeed) : null,
    windGustKmh: windGust !== null ? round1(windGust) : null,
    windDirectionCardinal: formatCardinalShort(
      (wind?.['direction'] as Record<string, unknown> | undefined)?.['cardinal']
    ),
    cloudCoverPct: asNullableNumber(part['cloudCover']),
    thunderstormProbabilityPct: asNullableNumber(part['thunderstormProbability']),
  };
}

export function normalizeGoogleAlertsPayload(raw: unknown): WeatherAlert[] {
  const arr = (raw as { weatherAlerts?: unknown[] } | undefined)?.weatherAlerts;
  if (!Array.isArray(arr)) return [];
  const alerts: WeatherAlert[] = [];
  for (const item of arr) {
    const rec = item as Record<string, unknown>;
    const titleObj = rec['alertTitle'] as { text?: string } | undefined;
    const title = typeof titleObj?.text === 'string' ? titleObj.text.trim() : '';
    if (!title) continue;
    const dataSource = rec['dataSource'] as { publisher?: string; name?: string; authorityUri?: string } | undefined;
    const instructions = Array.isArray(rec['instruction'])
      ? rec['instruction'].filter((v): v is string => typeof v === 'string' && v.trim().length > 0).map((s) => s.trim())
      : [];
    alerts.push({
      alertId: typeof rec['alertId'] === 'string' ? rec['alertId'] : title,
      title,
      eventType: typeof rec['eventType'] === 'string' ? rec['eventType'] : null,
      areaName: typeof rec['areaName'] === 'string' ? rec['areaName'] : null,
      severity: typeof rec['severity'] === 'string' ? rec['severity'] : null,
      urgency: typeof rec['urgency'] === 'string' ? rec['urgency'] : null,
      certainty: typeof rec['certainty'] === 'string' ? rec['certainty'] : null,
      description: typeof rec['description'] === 'string' ? rec['description'].trim() : null,
      instructions,
      startTime: typeof rec['startTime'] === 'string' ? rec['startTime'] : null,
      expirationTime: typeof rec['expirationTime'] === 'string' ? rec['expirationTime'] : null,
      publisher: dataSource?.name || dataSource?.publisher || null,
      authorityUri: safeHttpUrl(dataSource?.authorityUri),
    });
  }
  return alerts;
}

export function normalizeGoogleWeatherPayload(
  params: {
    current: unknown;
    hourly: unknown;
    daily: unknown;
    alerts?: unknown;
    latitude: number;
    longitude: number;
    name?: string;
    country?: string;
    admin1?: string;
  },
  now: Date = new Date()
): WeatherForecastResponse {
  const cur = params.current as Record<string, unknown> | undefined;
  const temp = extractTemperatureDegrees(cur?.['temperature']);
  if (!cur || temp === null) {
    throw new WeatherServiceError(
      'Google Weather API returned an incomplete current conditions payload.',
      502,
      'WEATHER_INVALID_PAYLOAD'
    );
  }

  const hourlyObj = params.hourly as { forecastHours?: unknown[]; timeZone?: { id?: string } } | undefined;
  const dailyObj = params.daily as { forecastDays?: unknown[]; timeZone?: { id?: string } } | undefined;

  const timezone =
    (cur['timeZone'] as { id?: string } | undefined)?.id ||
    hourlyObj?.timeZone?.id ||
    dailyObj?.timeZone?.id ||
    'UTC';

  const curCondObj = cur['weatherCondition'] as Record<string, unknown> | undefined;
  const curDesc = (curCondObj?.['description'] as { text?: string } | undefined)?.text;
  const curCondition = describeGoogleConditionType(
    typeof curCondObj?.['type'] === 'string' ? curCondObj['type'] : undefined,
    curDesc,
    curCondObj?.['iconBaseUri']
  );

  const curPrecip = cur['precipitation'] as Record<string, unknown> | undefined;
  const curWind = cur['wind'] as Record<string, unknown> | undefined;
  const curPressure = cur['airPressure'] as Record<string, unknown> | undefined;
  const curVisibility = cur['visibility'] as Record<string, unknown> | undefined;

  const feelsLikeRaw = extractTemperatureDegrees(cur['feelsLikeTemperature']);
  const dewPointRaw = extractTemperatureDegrees(cur['dewPoint']);
  const windSpeedRaw = extractSpeedValue(curWind?.['speed']);
  const windGustRaw = extractSpeedValue(curWind?.['gust']);
  const qpfRaw = asNullableNumber((curPrecip?.['qpf'] as Record<string, unknown> | undefined)?.['quantity']);
  const probRaw = asNullableNumber(
    (curPrecip?.['probability'] as Record<string, unknown> | undefined)?.['percent']
  );
  const visibilityRaw = asNullableNumber(curVisibility?.['distance']);
  const pressureRaw = asNullableNumber(curPressure?.['meanSeaLevelMillibars']);

  const hourlyRaw = Array.isArray(hourlyObj?.forecastHours) ? hourlyObj.forecastHours : [];
  const hourlyPoints: WeatherHourlyPoint[] = [];
  for (const item of hourlyRaw.slice(0, 24)) {
    const h = item as Record<string, unknown>;
    const hTemp = extractTemperatureDegrees(h['temperature']);
    if (hTemp === null) continue;
    const hCondObj = h['weatherCondition'] as Record<string, unknown> | undefined;
    const hDesc = (hCondObj?.['description'] as { text?: string } | undefined)?.text;
    const hPrecip = h['precipitation'] as Record<string, unknown> | undefined;
    const hWind = h['wind'] as Record<string, unknown> | undefined;
    const hDisplay = h['displayDateTime'] as Record<string, unknown> | undefined;
    const hInterval = h['interval'] as Record<string, unknown> | undefined;

    const timeStr =
      formatGoogleDisplayDateTime(hDisplay) ||
      formatUtcIsoToLocalHHMM(hInterval?.['startTime'], timezone) ||
      now.toISOString();

    hourlyPoints.push({
      time: timeStr,
      temperatureC: round1(hTemp),
      feelsLikeC: round1(extractTemperatureDegrees(h['feelsLikeTemperature']) ?? hTemp),
      humidityPct: Math.round(asNumber(h['relativeHumidity'], 0)),
      precipitationProbabilityPct: asNullableNumber(
        (hPrecip?.['probability'] as Record<string, unknown> | undefined)?.['percent']
      ),
      precipitationMm: round1(
        asNumber((hPrecip?.['qpf'] as Record<string, unknown> | undefined)?.['quantity'], 0)
      ),
      windSpeedKmh: round1(extractSpeedValue(hWind?.['speed']) ?? 0),
      uvIndex: asNullableNumber(h['uvIndex']),
      cloudCoverPct: asNullableNumber(h['cloudCover']),
      dewPointC: (() => {
        const dp = extractTemperatureDegrees(h['dewPoint']);
        return dp !== null ? round1(dp) : null;
      })(),
      weatherCode: -1,
      isDay: typeof h['isDaytime'] === 'boolean' ? h['isDaytime'] : true,
      condition: describeGoogleConditionType(
        typeof hCondObj?.['type'] === 'string' ? hCondObj['type'] : undefined,
        hDesc,
        hCondObj?.['iconBaseUri']
      ),
    });
  }

  const dailyRaw = Array.isArray(dailyObj?.forecastDays) ? dailyObj.forecastDays : [];
  const dailyPoints: WeatherDailyPoint[] = [];
  for (const item of dailyRaw.slice(0, 10)) {
    const d = item as Record<string, unknown>;
    const dateStr = formatGoogleDisplayDate(d['displayDate'] as Record<string, unknown> | undefined);
    if (!dateStr) continue;
    const maxT = extractTemperatureDegrees(d['maxTemperature']);
    const minT = extractTemperatureDegrees(d['minTemperature']);
    if (maxT === null || minT === null) continue;

    // Outside JP/KR, daytimeForecast is populated; inside JP/KR, fullDayForecast is populated.
    const dayPartRaw =
      (d['daytimeForecast'] as Record<string, unknown> | undefined) ||
      (d['fullDayForecast'] as Record<string, unknown> | undefined) ||
      (d['nighttimeForecast'] as Record<string, unknown> | undefined);
    const nightPartRaw = d['nighttimeForecast'] as Record<string, unknown> | undefined;

    const dCondObj = dayPartRaw?.['weatherCondition'] as Record<string, unknown> | undefined;
    const dDesc = (dCondObj?.['description'] as { text?: string } | undefined)?.text;
    const dPrecip = dayPartRaw?.['precipitation'] as Record<string, unknown> | undefined;
    const nPrecip = nightPartRaw?.['precipitation'] as Record<string, unknown> | undefined;
    const dWind = dayPartRaw?.['wind'] as Record<string, unknown> | undefined;
    const sunEvents = d['sunEvents'] as Record<string, unknown> | undefined;
    const moonEvents = d['moonEvents'] as Record<string, unknown> | undefined;

    const dayProb = asNullableNumber(
      (dPrecip?.['probability'] as Record<string, unknown> | undefined)?.['percent']
    );
    const nightProb = asNullableNumber(
      (nPrecip?.['probability'] as Record<string, unknown> | undefined)?.['percent']
    );
    const maxProb =
      dayProb !== null || nightProb !== null ? Math.max(dayProb ?? 0, nightProb ?? 0) : null;

    const dayQpf = asNumber((dPrecip?.['qpf'] as Record<string, unknown> | undefined)?.['quantity'], 0);
    const nightQpf = asNumber((nPrecip?.['qpf'] as Record<string, unknown> | undefined)?.['quantity'], 0);
    const feelsMax = extractTemperatureDegrees(d['feelsLikeMaxTemperature']);
    const feelsMin = extractTemperatureDegrees(d['feelsLikeMinTemperature']);

    dailyPoints.push({
      date: dateStr,
      tempMaxC: round1(maxT),
      tempMinC: round1(minT),
      feelsLikeMaxC: feelsMax !== null ? round1(feelsMax) : null,
      feelsLikeMinC: feelsMin !== null ? round1(feelsMin) : null,
      precipitationSumMm: round1(dayQpf + nightQpf),
      precipitationProbabilityMaxPct: maxProb,
      windSpeedMaxKmh: round1(
        extractSpeedValue(dWind?.['gust']) ?? extractSpeedValue(dWind?.['speed']) ?? 0
      ),
      uvIndexMax: asNullableNumber(dayPartRaw?.['uvIndex']),
      sunrise: formatUtcIsoToLocalHHMM(sunEvents?.['sunriseTime'], timezone),
      sunset: formatUtcIsoToLocalHHMM(sunEvents?.['sunsetTime'], timezone),
      moonPhase: typeof moonEvents?.['moonPhase'] === 'string' ? moonEvents['moonPhase'] : null,
      daytime: normalizeGoogleDayPart(dayPartRaw),
      nighttime: normalizeGoogleDayPart(nightPartRaw),
      weatherCode: -1,
      condition: describeGoogleConditionType(
        typeof dCondObj?.['type'] === 'string' ? dCondObj['type'] : undefined,
        dDesc,
        dCondObj?.['iconBaseUri']
      ),
    });
  }

  const histRaw = cur['currentConditionsHistory'] as Record<string, unknown> | undefined;
  const history24h: WeatherHistorySummary | null = histRaw
    ? {
        temperatureChangeC: (() => {
          const v = extractTemperatureDegrees(histRaw['temperatureChange']);
          return v !== null ? round1(v) : null;
        })(),
        maxTemperatureC: (() => {
          const v = extractTemperatureDegrees(histRaw['maxTemperature']);
          return v !== null ? round1(v) : null;
        })(),
        minTemperatureC: (() => {
          const v = extractTemperatureDegrees(histRaw['minTemperature']);
          return v !== null ? round1(v) : null;
        })(),
        precipitationMm: (() => {
          const v = asNullableNumber((histRaw['qpf'] as Record<string, unknown> | undefined)?.['quantity']);
          return v !== null ? round1(v) : null;
        })(),
      }
    : null;
  const alerts = normalizeGoogleAlertsPayload(params.alerts);

  const { localDateFormatted, localTimeFormatted } = formatLocalDateTime(timezone, now);

  return {
    provider: 'google-weather',
    configuredProvider: 'google-weather',
    accuracyTier: 'hyperlocal-google',
    fallbackActive: false,
    billingRequired: true,
    apiKeyRequired: true,
    attribution: 'Weather data by Google Maps Platform Weather API',
    attributionUrl: GOOGLE_WEATHER_ATTRIBUTION_URL,
    location: {
      name: params.name?.trim() || `${params.latitude.toFixed(2)}, ${params.longitude.toFixed(2)}`,
      country: params.country?.trim() || '',
      admin1: params.admin1?.trim() || undefined,
      latitude: params.latitude,
      longitude: params.longitude,
      timezone,
      timezoneAbbreviation: extractTimezoneAbbreviation(timezone, now),
      utcOffsetSeconds: extractUtcOffsetSeconds(timezone, now),
      elevationM: null,
    },
    localDateFormatted,
    localTimeFormatted,
    current: {
      time: typeof cur['currentTime'] === 'string' ? cur['currentTime'] : now.toISOString(),
      temperatureC: round1(temp),
      feelsLikeC: round1(feelsLikeRaw ?? temp),
      humidityPct: Math.round(asNumber(cur['relativeHumidity'], 0)),
      windSpeedKmh: round1(windSpeedRaw ?? 0),
      windGustKmh: windGustRaw !== null ? round1(windGustRaw) : null,
      windDirectionCardinal: formatCardinalShort(
        (curWind?.['direction'] as Record<string, unknown> | undefined)?.['cardinal']
      ),
      precipitationMm: round1(qpfRaw ?? 0),
      precipitationProbabilityPct: probRaw !== null ? Math.round(probRaw) : null,
      thunderstormProbabilityPct: asNullableNumber(cur['thunderstormProbability']),
      uvIndex: asNullableNumber(cur['uvIndex']),
      dewPointC: dewPointRaw !== null ? round1(dewPointRaw) : null,
      visibilityKm: visibilityRaw !== null ? round1(visibilityRaw) : null,
      cloudCoverPct: asNullableNumber(cur['cloudCover']),
      pressureHpa: pressureRaw !== null ? Math.round(pressureRaw) : null,
      weatherCode: curCondition.code,
      isDay: typeof cur['isDaytime'] === 'boolean' ? cur['isDaytime'] : true,
      condition: curCondition,
    },
    history24h,
    alerts,
    hourly: hourlyPoints,
    daily: dailyPoints,
    fetchedAt: now.toISOString(),
    cached: false,
    cacheTtlSeconds: Math.floor(FORECAST_CACHE_TTL_MS / 1000),
  };
}

export function normalizeGeocodingPayload(raw: unknown): WeatherLocationResult[] {
  const results = (raw as { results?: unknown[] })?.results;
  if (!Array.isArray(results)) return [];
  const normalized: WeatherLocationResult[] = [];
  for (const item of results) {
    const rec = item as Record<string, unknown>;
    const lat = asNullableNumber(rec['latitude']);
    const lng = asNullableNumber(rec['longitude']);
    const name = typeof rec['name'] === 'string' ? rec['name'].trim() : '';
    if (!name || lat === null || lng === null) continue;
    normalized.push({
      id: typeof rec['id'] === 'number' ? rec['id'] : 0,
      name,
      latitude: lat,
      longitude: lng,
      country: typeof rec['country'] === 'string' ? rec['country'] : '',
      countryCode: typeof rec['country_code'] === 'string' ? rec['country_code'] : '',
      admin1: typeof rec['admin1'] === 'string' ? rec['admin1'] : undefined,
      timezone: typeof rec['timezone'] === 'string' ? rec['timezone'] : 'UTC',
      population: asNullableNumber(rec['population']) ?? undefined,
      source: 'open-meteo',
    });
  }
  return normalized;
}

export function normalizeGoogleGeocodingPayload(raw: unknown): WeatherLocationResult[] {
  const payload = raw as { status?: string; results?: unknown[] };
  if (!payload || !Array.isArray(payload.results) || payload.results.length === 0) return [];
  const out: WeatherLocationResult[] = [];
  for (const item of payload.results) {
    const rec = item as Record<string, unknown>;
    const geom = (rec['geometry'] as { location?: { lat?: number; lng?: number } } | undefined)?.location;
    if (!geom || typeof geom.lat !== 'number' || typeof geom.lng !== 'number') continue;
    const comps = Array.isArray(rec['address_components'])
      ? (rec['address_components'] as Array<{ long_name?: string; short_name?: string; types?: string[] }>)
      : [];
    const pick = (type: string) => comps.find((c) => c.types?.includes(type));
    const locality = pick('locality') || pick('postal_town') || pick('administrative_area_level_2');
    const admin1 = pick('administrative_area_level_1');
    const country = pick('country');
    const formatted = typeof rec['formatted_address'] === 'string' ? rec['formatted_address'] : '';
    const name = locality?.long_name || admin1?.long_name || formatted.split(',')[0]?.trim() || '';
    if (!name) continue;
    out.push({
      id: typeof rec['place_id'] === 'string' ? rec['place_id'] : `${geom.lat.toFixed(4)},${geom.lng.toFixed(4)}`,
      name,
      latitude: geom.lat,
      longitude: geom.lng,
      country: country?.long_name || '',
      countryCode: country?.short_name || '',
      admin1: admin1?.long_name || undefined,
      timezone: '',
      source: 'google-weather',
    });
  }
  return out;
}

export function normalizeForecastPayload(
  raw: unknown,
  meta: {
    name?: string;
    country?: string;
    admin1?: string;
    fallbackReason?: string;
    configuredProvider?: WeatherProviderId;
  } = {},
  now: Date = new Date()
): WeatherForecastResponse {
  const data = raw as Record<string, unknown>;
  const current = data['current'] as Record<string, unknown> | undefined;
  const hourly = data['hourly'] as Record<string, unknown[]> | undefined;
  const daily = data['daily'] as Record<string, unknown[]> | undefined;

  if (!current || !hourly || !daily || !Array.isArray(hourly['time']) || !Array.isArray(daily['time'])) {
    throw new WeatherServiceError(
      'Open-Meteo returned an incomplete forecast payload.',
      502,
      'WEATHER_INVALID_PAYLOAD'
    );
  }

  const timezone = typeof data['timezone'] === 'string' && data['timezone'] ? data['timezone'] : 'UTC';
  const timezoneAbbreviation =
    typeof data['timezone_abbreviation'] === 'string' ? data['timezone_abbreviation'] : timezone;
  const utcOffsetSeconds = asNumber(data['utc_offset_seconds'], 0);
  const latitude = asNumber(data['latitude'], 0);
  const longitude = asNumber(data['longitude'], 0);
  const elevationM = asNullableNumber(data['elevation']);

  const currentTimeStr = typeof current['time'] === 'string' ? current['time'] : '';
  const currentHourPrefix = currentTimeStr.slice(0, 13);
  const hourlyTimes = hourly['time'] as string[];

  let startIdx = hourlyTimes.findIndex((t) => typeof t === 'string' && t.slice(0, 13) >= currentHourPrefix);
  if (startIdx < 0) startIdx = 0;

  const currentUvRaw = asNullableNumber(current['uv_index']);
  const hourlyUvArr = Array.isArray(hourly['uv_index']) ? hourly['uv_index'] : [];
  const uvIndex = currentUvRaw ?? asNullableNumber(hourlyUvArr[startIdx]);

  const hourlyVisArr = Array.isArray(hourly['visibility']) ? hourly['visibility'] : [];
  const matchedVisM = asNullableNumber(hourlyVisArr[startIdx]);
  const hourlyDewArr = Array.isArray(hourly['dew_point_2m']) ? hourly['dew_point_2m'] : [];
  const matchedDewC = asNullableNumber(hourlyDewArr[startIdx]);
  const hourlyProbArr = Array.isArray(hourly['precipitation_probability'])
    ? hourly['precipitation_probability']
    : [];
  const matchedProb = asNullableNumber(hourlyProbArr[startIdx]);

  const currentCode = Math.round(asNumber(current['weather_code'], -1));
  const currentTemp = round1(asNumber(current['temperature_2m']));
  const currentFeels = round1(asNumber(current['apparent_temperature']));
  const currentHumidity = Math.round(asNumber(current['relative_humidity_2m']));
  const currentWind = round1(asNumber(current['wind_speed_10m']));
  const currentWindGust = asNullableNumber(current['wind_gusts_10m']);
  const currentCloud = asNullableNumber(current['cloud_cover']);
  const currentPressure = asNullableNumber(current['pressure_msl']);
  const isDay = asNumber(current['is_day'], 1) === 1;

  const hourlyPoints: WeatherHourlyPoint[] = [];
  for (let i = startIdx; i < Math.min(startIdx + 24, hourlyTimes.length); i++) {
    const t = hourlyTimes[i];
    if (typeof t !== 'string') continue;
    const isNowSlot = i === startIdx;
    const hCode = isNowSlot ? currentCode : Math.round(asNumber(hourly['weather_code']?.[i], -1));
    const hIsDay = isNowSlot ? isDay : asNumber(hourly['is_day']?.[i], 1) === 1;
    hourlyPoints.push({
      time: t,
      temperatureC: isNowSlot ? currentTemp : round1(asNumber(hourly['temperature_2m']?.[i])),
      feelsLikeC: isNowSlot ? currentFeels : round1(asNumber(hourly['apparent_temperature']?.[i])),
      humidityPct: isNowSlot ? currentHumidity : Math.round(asNumber(hourly['relative_humidity_2m']?.[i])),
      precipitationProbabilityPct: asNullableNumber(hourly['precipitation_probability']?.[i]),
      precipitationMm: round1(asNumber(hourly['precipitation']?.[i])),
      windSpeedKmh: isNowSlot ? currentWind : round1(asNumber(hourly['wind_speed_10m']?.[i])),
      uvIndex:
        asNullableNumber(hourly['uv_index']?.[i]) !== null
          ? round1(asNumber(hourly['uv_index']?.[i]))
          : null,
      cloudCoverPct: null,
      dewPointC:
        asNullableNumber(hourly['dew_point_2m']?.[i]) !== null
          ? round1(asNumber(hourly['dew_point_2m']?.[i]))
          : null,
      weatherCode: hCode,
      isDay: hIsDay,
      condition: describeWmoCode(hCode),
    });
  }

  const dailyTimes = daily['time'] as string[];
  const dailyPoints: WeatherDailyPoint[] = [];
  for (let i = 0; i < Math.min(10, dailyTimes.length); i++) {
    const d = dailyTimes[i];
    if (typeof d !== 'string') continue;
    const dCode = Math.round(asNumber(daily['weather_code']?.[i], -1));
    dailyPoints.push({
      date: d,
      tempMaxC: round1(asNumber(daily['temperature_2m_max']?.[i])),
      tempMinC: round1(asNumber(daily['temperature_2m_min']?.[i])),
      feelsLikeMaxC: null,
      feelsLikeMinC: null,
      precipitationSumMm: round1(asNumber(daily['precipitation_sum']?.[i])),
      precipitationProbabilityMaxPct: asNullableNumber(daily['precipitation_probability_max']?.[i]),
      windSpeedMaxKmh: round1(asNumber(daily['wind_speed_10m_max']?.[i])),
      uvIndexMax:
        asNullableNumber(daily['uv_index_max']?.[i]) !== null
          ? round1(asNumber(daily['uv_index_max']?.[i]))
          : null,
      sunrise: typeof daily['sunrise']?.[i] === 'string' ? (daily['sunrise'][i] as string) : null,
      sunset: typeof daily['sunset']?.[i] === 'string' ? (daily['sunset'][i] as string) : null,
      moonPhase: null,
      daytime: null,
      nighttime: null,
      weatherCode: dCode,
      condition: describeWmoCode(dCode),
    });
  }

  const { localDateFormatted, localTimeFormatted } = formatLocalDateTime(timezone, now);
  const configuredProvider = meta.configuredProvider ?? (isGoogleWeatherConfigured() ? 'google-weather' : 'open-meteo');

  return {
    provider: 'open-meteo',
    configuredProvider,
    accuracyTier: 'model-open-meteo',
    fallbackActive: Boolean(meta.fallbackReason),
    ...(meta.fallbackReason ? { fallbackReason: meta.fallbackReason } : {}),
    billingRequired: false,
    apiKeyRequired: false,
    attribution: 'Weather data by Open-Meteo.com',
    attributionUrl: 'https://open-meteo.com/',
    location: {
      name: meta.name?.trim() || `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`,
      country: meta.country?.trim() || '',
      admin1: meta.admin1?.trim() || undefined,
      latitude,
      longitude,
      timezone,
      timezoneAbbreviation,
      utcOffsetSeconds,
      elevationM,
    },
    localDateFormatted,
    localTimeFormatted,
    current: {
      time: currentTimeStr || now.toISOString(),
      temperatureC: currentTemp,
      feelsLikeC: currentFeels,
      humidityPct: currentHumidity,
      windSpeedKmh: currentWind,
      windGustKmh: currentWindGust !== null ? round1(currentWindGust) : null,
      windDirectionCardinal: null,
      precipitationMm: round1(asNumber(current['precipitation'])),
      precipitationProbabilityPct: matchedProb !== null ? Math.round(matchedProb) : null,
      thunderstormProbabilityPct: null,
      uvIndex: uvIndex !== null ? round1(uvIndex) : null,
      dewPointC: matchedDewC !== null ? round1(matchedDewC) : null,
      visibilityKm: matchedVisM !== null ? round1(matchedVisM / 1000) : null,
      cloudCoverPct: currentCloud !== null ? Math.round(currentCloud) : null,
      pressureHpa: currentPressure !== null ? Math.round(currentPressure) : null,
      weatherCode: currentCode,
      isDay,
      condition: describeWmoCode(currentCode),
    },
    history24h: null,
    alerts: [],
    hourly: hourlyPoints,
    daily: dailyPoints,
    fetchedAt: now.toISOString(),
    cached: false,
    cacheTtlSeconds: Math.floor(FORECAST_CACHE_TTL_MS / 1000),
  };
}

async function fetchJsonWithTimeout(
  url: string,
  opts: { headers?: Record<string, string>; providerLabel: string }
): Promise<{ ok: true; data: unknown } | { ok: false; status: number; bodyText: string; networkError?: string }> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'TripMateAI/1.0',
        ...(opts.headers ?? {}),
      },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      bodyText: '',
      networkError: isTimeout
        ? `${opts.providerLabel} timed out. Please try refreshing.`
        : `Unable to reach ${opts.providerLabel}.`,
    };
  }

  const bodyText = await response.text();
  if (!response.ok) {
    return { ok: false, status: response.status, bodyText };
  }

  try {
    return { ok: true, data: JSON.parse(bodyText) as unknown };
  } catch {
    return {
      ok: false,
      status: 502,
      bodyText: '',
      networkError: `Received an unreadable response from ${opts.providerLabel}.`,
    };
  }
}

async function fetchGoogleWeatherBundle(params: {
  latitude: number;
  longitude: number;
  name?: string;
  country?: string;
  admin1?: string;
}): Promise<WeatherForecastResponse> {
  const key = getGoogleServerKey();
  if (!key) {
    throw new WeatherServiceError(
      'Google Maps API key is not available yet. Please enable Google Maps to activate Google Weather API.',
      503,
      'GOOGLE_WEATHER_NOT_CONFIGURED'
    );
  }

  const makeUrl = (path: string, extra: Record<string, string>) => {
    const url = new URL(`${GOOGLE_WEATHER_BASE_URL}/${path}`);
    url.searchParams.set('key', key);
    url.searchParams.set('location.latitude', params.latitude.toFixed(5));
    url.searchParams.set('location.longitude', params.longitude.toFixed(5));
    url.searchParams.set('unitsSystem', 'METRIC');
    url.searchParams.set('languageCode', 'en');
    for (const [k, v] of Object.entries(extra)) url.searchParams.set(k, v);
    return url.toString();
  };

  const headers = {
    [GOOGLE_MAPS_ATTRIBUTION_HEADER]: GOOGLE_MAPS_SOLUTION_ID,
  };

  const [curRes, hourRes, dayRes, alertRes] = await Promise.all([
    fetchJsonWithTimeout(makeUrl('currentConditions:lookup', {}), {
      headers,
      providerLabel: 'Google Weather API',
    }),
    fetchJsonWithTimeout(makeUrl('forecast/hours:lookup', { hours: '24', pageSize: '24' }), {
      headers,
      providerLabel: 'Google Weather API',
    }),
    fetchJsonWithTimeout(makeUrl('forecast/days:lookup', { days: '10', pageSize: '10' }), {
      headers,
      providerLabel: 'Google Weather API',
    }),
    fetchJsonWithTimeout(makeUrl('publicAlerts:lookup', {}), {
      headers,
      providerLabel: 'Google Weather Alerts',
    }),
  ]);

  if (!curRes.ok) {
    if (curRes.networkError) {
      throw new WeatherServiceError(curRes.networkError, curRes.status, 'GOOGLE_WEATHER_NETWORK_ERROR');
    }
    throw mapGoogleWeatherError(curRes.status, curRes.bodyText);
  }

  return normalizeGoogleWeatherPayload({
    current: curRes.data,
    hourly: hourRes.ok ? hourRes.data : undefined,
    daily: dayRes.ok ? dayRes.data : undefined,
    alerts: alertRes.ok ? alertRes.data : undefined,
    latitude: params.latitude,
    longitude: params.longitude,
    name: params.name,
    country: params.country,
    admin1: params.admin1,
  });
}

async function fetchOpenMeteoForecast(params: {
  latitude: number;
  longitude: number;
  name?: string;
  country?: string;
  admin1?: string;
  fallbackReason?: string;
}): Promise<WeatherForecastResponse> {
  const qs = new URLSearchParams({
    latitude: params.latitude.toFixed(4),
    longitude: params.longitude.toFixed(4),
    current:
      'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,cloud_cover,pressure_msl',
    hourly:
      'temperature_2m,relative_humidity_2m,apparent_temperature,dew_point_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,uv_index,visibility,is_day',
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max',
    timezone: 'auto',
    forecast_days: '10',
    wind_speed_unit: 'kmh',
    temperature_unit: 'celsius',
    precipitation_unit: 'mm',
  });

  const res = await fetchJsonWithTimeout(`${OPEN_METEO_FORECAST_URL}?${qs.toString()}`, {
    providerLabel: 'Open-Meteo weather service',
  });

  if (!res.ok) {
    if (res.networkError) {
      throw new WeatherServiceError(res.networkError, res.status, 'WEATHER_NETWORK_ERROR');
    }
    throw new WeatherServiceError(
      `Open-Meteo returned HTTP ${res.status}. Please try again shortly.`,
      res.status === 429 ? 429 : 502,
      res.status === 429 ? 'WEATHER_RATE_LIMITED' : 'WEATHER_UPSTREAM_ERROR'
    );
  }

  return normalizeForecastPayload(res.data, {
    name: params.name,
    country: params.country,
    admin1: params.admin1,
    fallbackReason: params.fallbackReason,
    configuredProvider: isGoogleWeatherConfigured() ? 'google-weather' : 'open-meteo',
  });
}

export async function searchWeatherLocations(
  query: string,
  count = 8,
  preference: WeatherProviderPreference = 'auto'
): Promise<{ provider: WeatherProviderId; results: WeatherLocationResult[] }> {
  const cleanQuery = query.trim();
  if (cleanQuery.length < 2) {
    throw new WeatherServiceError('Please enter at least 2 characters to search.', 400, 'QUERY_TOO_SHORT');
  }
  const safeCount = Math.min(10, Math.max(1, Math.floor(count)));
  const useGoogle = preference !== 'open-meteo' && isGoogleWeatherConfigured();
  const cacheKey = `${useGoogle ? 'g' : 'om'}::${cleanQuery.toLowerCase()}::${safeCount}`;
  const hit = getCached(geocodeCache, cacheKey);
  if (hit) {
    return { provider: useGoogle ? 'google-weather' : 'open-meteo', results: hit };
  }

  if (useGoogle) {
    const qs = new URLSearchParams({
      address: cleanQuery,
      language: 'en',
      key: getGoogleServerKey(),
    });
    const res = await fetchJsonWithTimeout(`${GOOGLE_GEOCODE_URL}?${qs.toString()}`, {
      headers: { [GOOGLE_MAPS_ATTRIBUTION_HEADER]: GOOGLE_MAPS_SOLUTION_ID },
      providerLabel: 'Google Geocoding API',
    });
    if (res.ok) {
      const results = normalizeGoogleGeocodingPayload(res.data).slice(0, safeCount);
      if (results.length > 0) {
        setCached(geocodeCache, cacheKey, results, GEOCODE_CACHE_TTL_MS);
        return { provider: 'google-weather', results };
      }
    } else if (preference === 'google') {
      throw mapGoogleWeatherError(res.status, res.bodyText);
    }
  }

  const qs = new URLSearchParams({
    name: cleanQuery,
    count: String(safeCount),
    language: 'en',
    format: 'json',
  });
  const res = await fetchJsonWithTimeout(`${OPEN_METEO_GEOCODING_URL}?${qs.toString()}`, {
    providerLabel: 'Open-Meteo geocoding service',
  });
  if (!res.ok) {
    throw new WeatherServiceError(
      res.networkError || `Geocoding returned HTTP ${res.status}.`,
      res.status === 429 ? 429 : 502,
      'WEATHER_GEOCODING_ERROR'
    );
  }
  const results = normalizeGeocodingPayload(res.data);
  setCached(geocodeCache, `om::${cleanQuery.toLowerCase()}::${safeCount}`, results, GEOCODE_CACHE_TTL_MS);
  return { provider: 'open-meteo', results };
}

export async function getWeatherForecastByCoords(params: {
  latitude: number;
  longitude: number;
  name?: string;
  country?: string;
  admin1?: string;
  bypassCache?: boolean;
  provider?: WeatherProviderPreference;
}): Promise<WeatherForecastResponse> {
  const { latitude, longitude, name, country, admin1, bypassCache = false, provider = 'auto' } = params;
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new WeatherServiceError('Latitude must be between -90 and 90.', 400, 'INVALID_LATITUDE');
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new WeatherServiceError('Longitude must be between -180 and 180.', 400, 'INVALID_LONGITUDE');
  }

  const cacheKey = `${provider}::${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  if (!bypassCache) {
    const hit = getCached(forecastCache, cacheKey);
    if (hit) {
      const { localDateFormatted, localTimeFormatted } = formatLocalDateTime(hit.location.timezone);
      return {
        ...hit,
        location: {
          ...hit.location,
          name: name?.trim() || hit.location.name,
          country: country?.trim() || hit.location.country,
          admin1: admin1?.trim() || hit.location.admin1,
        },
        localDateFormatted,
        localTimeFormatted,
        cached: true,
      };
    }
  }

  const googleConfigured = isGoogleWeatherConfigured();
  let normalized: WeatherForecastResponse;

  if (provider === 'open-meteo') {
    normalized = await fetchOpenMeteoForecast({ latitude, longitude, name, country, admin1 });
  } else if (provider === 'google') {
    normalized = await fetchGoogleWeatherBundle({ latitude, longitude, name, country, admin1 });
  } else if (googleConfigured) {
    try {
      normalized = await fetchGoogleWeatherBundle({ latitude, longitude, name, country, admin1 });
    } catch (err) {
      const reason =
        err instanceof WeatherServiceError
          ? `${err.message} Showing Open-Meteo fallback.`
          : 'Google Weather API unavailable. Showing Open-Meteo fallback.';
      normalized = await fetchOpenMeteoForecast({
        latitude,
        longitude,
        name,
        country,
        admin1,
        fallbackReason: reason,
      });
    }
  } else {
    normalized = await fetchOpenMeteoForecast({
      latitude,
      longitude,
      name,
      country,
      admin1,
      fallbackReason: 'Using Open-Meteo live forecast while Google Weather API finishes connecting.',
    });
  }

  setCached(forecastCache, cacheKey, normalized, FORECAST_CACHE_TTL_MS);
  return normalized;
}

export async function getWeatherByPlaceName(
  placeQuery: string,
  bypassCache = false,
  provider: WeatherProviderPreference = 'auto'
): Promise<WeatherForecastResponse> {
  const cleaned = placeQuery.trim();
  if (cleaned.length < 2) {
    throw new WeatherServiceError('Please provide a destination or city name.', 400, 'QUERY_TOO_SHORT');
  }

  let search = await searchWeatherLocations(cleaned, 3, provider);
  if (search.results.length === 0 && cleaned.includes(',')) {
    const parts = cleaned
      .split(',')
      .map((p) => p.trim())
      .filter((p) => p.length >= 2);
    for (let i = parts.length - 1; i >= 0 && search.results.length === 0; i--) {
      search = await searchWeatherLocations(parts[i]!, 3, provider);
    }
  }

  if (search.results.length === 0) {
    throw new WeatherServiceError(
      `No matching location found for "${cleaned}". Try searching by city name.`,
      404,
      'LOCATION_NOT_FOUND'
    );
  }

  const top = search.results[0]!;
  return getWeatherForecastByCoords({
    latitude: top.latitude,
    longitude: top.longitude,
    name: top.name,
    country: top.country,
    admin1: top.admin1,
    bypassCache,
    provider,
  });
}
