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

export interface WeatherConditionDTO {
  code: number;
  label: string;
  category: WeatherCategory;
  type?: string;
  iconUrl?: string | null;
  iconDarkUrl?: string | null;
}

export interface WeatherLocationDTO {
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

export interface WeatherProviderStatusDTO {
  googleWeatherConfigured: boolean;
  googleGeocodingConfigured: boolean;
  activePrimaryProvider: WeatherProviderId;
  note: string;
}

export interface WeatherDayPartDTO {
  condition: WeatherConditionDTO;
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

export interface WeatherAlertDTO {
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

export interface WeatherHistorySummaryDTO {
  temperatureChangeC: number | null;
  maxTemperatureC: number | null;
  minTemperatureC: number | null;
  precipitationMm: number | null;
}

export interface WeatherForecastDTO {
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
  current: {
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
    condition: WeatherConditionDTO;
  };
  history24h?: WeatherHistorySummaryDTO | null;
  alerts?: WeatherAlertDTO[];
  hourly: Array<{
    time: string;
    temperatureC: number;
    feelsLikeC: number;
    humidityPct: number;
    precipitationProbabilityPct: number | null;
    precipitationMm: number;
    windSpeedKmh: number;
    uvIndex: number | null;
    cloudCoverPct?: number | null;
    dewPointC?: number | null;
    weatherCode: number;
    isDay: boolean;
    condition: WeatherConditionDTO;
  }>;
  daily: Array<{
    date: string;
    tempMaxC: number;
    tempMinC: number;
    feelsLikeMaxC?: number | null;
    feelsLikeMinC?: number | null;
    precipitationSumMm: number;
    precipitationProbabilityMaxPct: number | null;
    windSpeedMaxKmh: number;
    uvIndexMax: number | null;
    sunrise: string | null;
    sunset: string | null;
    moonPhase?: string | null;
    daytime?: WeatherDayPartDTO | null;
    nighttime?: WeatherDayPartDTO | null;
    weatherCode: number;
    condition: WeatherConditionDTO;
  }>;
  fetchedAt: string;
  cached: boolean;
  cacheTtlSeconds: number;
}

export function formatTempC(temp: number): string {
  if (!Number.isFinite(temp)) return '—';
  return `${Math.round(temp)}°C`;
}

export function getUvCategory(uv: number | null): { label: string; colorClass: string } {
  if (uv === null || !Number.isFinite(uv)) {
    return { label: 'N/A', colorClass: 'text-slate-500' };
  }
  if (uv < 3) return { label: 'Low', colorClass: 'text-emerald-700' };
  if (uv < 6) return { label: 'Moderate', colorClass: 'text-amber-700' };
  if (uv < 8) return { label: 'High', colorClass: 'text-orange-700' };
  if (uv < 11) return { label: 'Very High', colorClass: 'text-red-700' };
  return { label: 'Extreme', colorClass: 'text-purple-700' };
}

export function formatMoonPhase(raw?: string | null): string | null {
  if (!raw) return null;
  return raw
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function formatAlertSeverity(severity?: string | null): {
  label: string;
  badgeClass: string;
  containerClass: string;
} {
  const s = (severity || '').toUpperCase();
  if (s === 'EXTREME') {
    return {
      label: 'Extreme',
      badgeClass: 'bg-red-700 text-white',
      containerClass: 'bg-red-50 border-red-300 text-red-950',
    };
  }
  if (s === 'SEVERE') {
    return {
      label: 'Severe',
      badgeClass: 'bg-orange-600 text-white',
      containerClass: 'bg-orange-50 border-orange-300 text-orange-950',
    };
  }
  if (s === 'MODERATE') {
    return {
      label: 'Moderate',
      badgeClass: 'bg-amber-600 text-white',
      containerClass: 'bg-amber-50 border-amber-300 text-amber-950',
    };
  }
  return {
    label: s ? s.charAt(0) + s.slice(1).toLowerCase() : 'Advisory',
    badgeClass: 'bg-sky-700 text-white',
    containerClass: 'bg-sky-50 border-sky-200 text-sky-950',
  };
}

export function formatHourLabel(isoLocalTime: string): string {
  const match = isoLocalTime.match(/T(\d{2}):(\d{2})/);
  if (!match) return isoLocalTime;
  const hour24 = Number(match[1]);
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12} ${suffix}`;
}

export function formatSunTime(isoLocalTime: string | null): string {
  if (!isoLocalTime) return '—';
  const match = isoLocalTime.match(/T(\d{2}):(\d{2})/);
  if (!match) return '—';
  const hour24 = Number(match[1]);
  const minute = match[2];
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute} ${suffix}`;
}

export function formatDailyLabel(isoDate: string, index: number): { day: string; dateShort: string } {
  if (index === 0) {
    const [, m, d] = isoDate.split('-');
    return { day: 'Today', dateShort: `${d}/${m}` };
  }
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return { day: isoDate, dateShort: '' };
  const utcDate = new Date(Date.UTC(parts[0]!, parts[1]! - 1, parts[2]!));
  const day = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' }).format(utcDate);
  const dateShort = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  }).format(utcDate);
  return { day, dateShort };
}

export function computeTempBarRange(
  minC: number,
  maxC: number,
  globalMinC: number,
  globalMaxC: number
): { leftPct: number; widthPct: number } {
  const span = Math.max(1, globalMaxC - globalMinC);
  const leftPct = Math.max(0, Math.min(100, ((minC - globalMinC) / span) * 100));
  const widthPct = Math.max(8, Math.min(100 - leftPct, ((maxC - minC) / span) * 100));
  return { leftPct, widthPct };
}
