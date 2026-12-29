import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Droplets,
  Wind,
  CloudRain,
  Sun,
  RefreshCw,
  MapPin,
  Clock,
  AlertCircle,
  AlertTriangle,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Sunrise,
  Sunset,
  Eye,
  Cloud,
  Gauge,
  Thermometer,
  Info,
  Zap,
  Moon,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import {
  computeTempBarRange,
  formatAlertSeverity,
  formatDailyLabel,
  formatHourLabel,
  formatMoonPhase,
  formatSunTime,
  formatTempC,
  getUvCategory,
  type WeatherDayPartDTO,
  type WeatherForecastDTO,
} from '../../utils/weatherFormat';
import { WeatherIcon } from './WeatherIcon';

type HourlyMetricTab = 'temp' | 'rain' | 'wind' | 'uv';

export interface WeatherCardProps {
  /** Preferred: pass exact destination latitude/longitude when known */
  lat?: number;
  lng?: number;
  /** Fallback or standalone place lookup (Google Geocoding API when configured) */
  query?: string;
  /** Display title override */
  locationName?: string;
  country?: string;
  admin1?: string;
  heading?: string;
  variant?: 'full' | 'compact';
  className?: string;
}

function DayPartPanel({
  title,
  icon,
  part,
  isDay,
}: {
  title: string;
  icon: React.ReactNode;
  part: WeatherDayPartDTO;
  isDay: boolean;
}) {
  return (
    <div className="rounded-xl bg-white border border-slate-200/80 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-600">
          {icon}
          {title}
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0b1f3a]">
          <WeatherIcon
            category={part.condition.category}
            isDay={isDay}
            iconUrl={part.condition.iconUrl}
            alt={part.condition.label}
            className="w-5 h-5"
          />
          {part.condition.label}
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5 text-[11px] text-slate-600">
        {part.precipitationProbabilityPct !== null && (
          <div>
            Rain:{' '}
            <strong className="font-mono tabular-nums text-[#0b1f3a]">
              {Math.round(part.precipitationProbabilityPct)}%
            </strong>
            {part.precipitationMm !== null && part.precipitationMm > 0
              ? ` (${part.precipitationMm.toFixed(1)} mm)`
              : ''}
          </div>
        )}
        {part.humidityPct !== null && (
          <div>
            Humidity:{' '}
            <strong className="font-mono tabular-nums text-[#0b1f3a]">
              {Math.round(part.humidityPct)}%
            </strong>
          </div>
        )}
        {part.windSpeedKmh !== null && (
          <div>
            Wind:{' '}
            <strong className="font-mono tabular-nums text-[#0b1f3a]">
              {Math.round(part.windSpeedKmh)} km/h
            </strong>
            {part.windDirectionCardinal ? ` ${part.windDirectionCardinal}` : ''}
          </div>
        )}
        {part.cloudCoverPct !== null && (
          <div>
            Cloud:{' '}
            <strong className="font-mono tabular-nums text-[#0b1f3a]">
              {Math.round(part.cloudCoverPct)}%
            </strong>
          </div>
        )}
        {part.uvIndex !== null && (
          <div>
            UV:{' '}
            <strong className="font-mono tabular-nums text-[#0b1f3a]">
              {part.uvIndex.toFixed(0)}
            </strong>
          </div>
        )}
        {part.thunderstormProbabilityPct !== null && part.thunderstormProbabilityPct > 0 && (
          <div className="text-amber-700 font-medium">
            Storm:{' '}
            <strong className="font-mono tabular-nums">
              {Math.round(part.thunderstormProbabilityPct)}%
            </strong>
          </div>
        )}
      </div>
    </div>
  );
}

export function WeatherCard({
  lat,
  lng,
  query,
  locationName,
  country,
  admin1,
  heading,
  variant = 'full',
  className = '',
}: WeatherCardProps) {
  const [data, setData] = useState<WeatherForecastDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(variant === 'full');
  const [hourlyTab, setHourlyTab] = useState<HourlyMetricTab>('temp');
  const [selectedDayDate, setSelectedDayDate] = useState<string | null>(null);
  const [expandedAlertId, setExpandedAlertId] = useState<string | null>(null);

  const hasCoords = typeof lat === 'number' && Number.isFinite(lat) && typeof lng === 'number' && Number.isFinite(lng);
  const cleanQuery = (query ?? '').trim();

  const fetchWeather = useCallback(
    async (refresh = false) => {
      if (!hasCoords && cleanQuery.length < 2) {
        setLoading(false);
        setError(null);
        setData(null);
        return;
      }

      if (refresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const res = hasCoords
          ? await apiClient.getWeatherByCoords({
              lat: lat!,
              lng: lng!,
              name: locationName,
              country,
              admin1,
              refresh,
            })
          : await apiClient.getWeatherByPlace(cleanQuery, refresh);
        setData(res);
        setSelectedDayDate(null);
      } catch (err) {
        setData(null);
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to load live weather right now. Please try again.';
        if (
          message.toLowerCase().includes('quota exceeded') ||
          (err && typeof err === 'object' && 'status' in err && (err as { status?: number }).status === 429)
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setError(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [hasCoords, lat, lng, cleanQuery, locationName, country, admin1]
  );

  useEffect(() => {
    void fetchWeather(false);
  }, [fetchWeather]);

  useEffect(() => {
    if (variant === 'full') setExpanded(true);
  }, [variant]);

  const weeklyRange = useMemo(() => {
    if (!data || data.daily.length === 0) return { min: 0, max: 40 };
    const mins = data.daily.map((d) => d.tempMinC);
    const maxs = data.daily.map((d) => d.tempMaxC);
    return { min: Math.min(...mins), max: Math.max(...maxs) };
  }, [data]);

  if (!hasCoords && cleanQuery.length < 2) {
    return null;
  }

  if (loading) {
    return (
      <section
        className={`bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 ${className}`}
        aria-live="polite"
        aria-busy="true"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="space-y-2">
            <div className="h-5 w-44 rounded bg-slate-200 animate-pulse" />
            <div className="h-3.5 w-60 rounded bg-slate-100 animate-pulse" />
          </div>
          <div className="h-9 w-9 rounded-lg bg-slate-100 animate-pulse" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 rounded-xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      </section>
    );
  }

  if (error || !data) {
    return (
      <section
        className={`bg-white rounded-2xl border border-amber-200 p-5 sm:p-6 ${className}`}
        role="alert"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-[#0b1f3a]">
                {heading || `Live weather unavailable${locationName || cleanQuery ? ` for ${locationName || cleanQuery}` : ''}`}
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                {error || 'No weather data returned.'} No placeholder forecast is shown.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void fetchWeather(true)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-[#0b1f3a] hover:bg-slate-50 shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      </section>
    );
  }

  const uvMeta = getUvCategory(data.current.uvIndex);
  const displayPlace = [
    data.location.name,
    data.location.admin1 && data.location.admin1 !== data.location.name ? data.location.admin1 : null,
    data.location.country || null,
  ]
    .filter(Boolean)
    .join(', ');

  const isGoogle = data.provider === 'google-weather';
  const dayCount = data.daily.length;
  const secondaryStats: Array<{ label: string; value: string; icon: React.ReactNode }> = [];
  if (data.current.dewPointC !== null) {
    secondaryStats.push({
      label: 'Dew point',
      value: formatTempC(data.current.dewPointC),
      icon: <Thermometer className="w-3.5 h-3.5 text-teal-600" />,
    });
  }
  if (data.current.visibilityKm !== null) {
    secondaryStats.push({
      label: 'Visibility',
      value: `${data.current.visibilityKm.toFixed(1)} km`,
      icon: <Eye className="w-3.5 h-3.5 text-slate-600" />,
    });
  }
  if (data.current.cloudCoverPct !== null) {
    secondaryStats.push({
      label: 'Cloud cover',
      value: `${Math.round(data.current.cloudCoverPct)}%`,
      icon: <Cloud className="w-3.5 h-3.5 text-slate-500" />,
    });
  }
  if (data.current.pressureHpa !== null) {
    secondaryStats.push({
      label: 'Pressure',
      value: `${Math.round(data.current.pressureHpa)} hPa`,
      icon: <Gauge className="w-3.5 h-3.5 text-indigo-600" />,
    });
  }
  if (data.current.thunderstormProbabilityPct !== null && data.current.thunderstormProbabilityPct > 0) {
    secondaryStats.push({
      label: 'Storm risk',
      value: `${Math.round(data.current.thunderstormProbabilityPct)}%`,
      icon: <Zap className="w-3.5 h-3.5 text-amber-600" />,
    });
  }
  if (data.history24h && data.history24h.temperatureChangeC !== null) {
    const diff = data.history24h.temperatureChangeC;
    secondaryStats.push({
      label: '24h change',
      value: `${diff > 0 ? '+' : ''}${diff.toFixed(1)}°C`,
      icon:
        diff >= 0 ? (
          <TrendingUp className="w-3.5 h-3.5 text-orange-500" />
        ) : (
          <TrendingDown className="w-3.5 h-3.5 text-sky-600" />
        ),
    });
  }

  const activeAlerts = Array.isArray(data.alerts) ? data.alerts : [];
  const hourlyTabs: Array<{ id: HourlyMetricTab; label: string }> = [
    { id: 'temp', label: 'Temp' },
    { id: 'rain', label: 'Rain %' },
    { id: 'wind', label: 'Wind' },
    { id: 'uv', label: 'UV' },
  ];

  return (
    <section
      className={`bg-white rounded-2xl border border-slate-200 overflow-hidden ${className}`}
      aria-label={`Weather forecast for ${data.location.name}`}
    >
      {/* Top Current Weather Header */}
      <div className="bg-gradient-to-br from-[#0b1f3a] via-[#102a4e] to-[#1d4ed8]/90 text-white p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            {heading && (
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-200 mb-1">
                {heading}
              </p>
            )}
            <h3 className="text-lg sm:text-xl font-bold flex items-center gap-2 leading-snug">
              <MapPin className="w-4 h-4 text-sky-300 shrink-0" />
              <span className="break-words">{displayPlace}</span>
            </h3>
            <p className="text-xs text-slate-200 mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                {data.localDateFormatted} · {data.localTimeFormatted}
              </span>
              <span className="text-sky-200/80">
                ({data.location.timezone} · {data.location.timezoneAbbreviation})
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void fetchWeather(true)}
              disabled={refreshing}
              aria-label={`Refresh weather for ${data.location.name}`}
              title="Refresh live weather"
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-colors disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{refreshing ? 'Updating...' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/10 flex items-center justify-center shrink-0">
              <WeatherIcon
                category={data.current.condition.category}
                isDay={data.current.isDay}
                iconUrl={data.current.condition.iconDarkUrl || data.current.condition.iconUrl}
                alt={data.current.condition.label}
                className="w-9 h-9 sm:w-10 sm:h-10"
              />
            </div>
            <div>
              <p className="text-4xl sm:text-5xl font-bold font-mono tabular-nums leading-none">
                {formatTempC(data.current.temperatureC)}
              </p>
              <p className="text-sm font-medium text-sky-100 mt-1.5">
                {data.current.condition.label}
              </p>
            </div>
          </div>

          {data.daily[0] && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-200">
              <span className="font-mono tabular-nums">
                H: <strong className="text-white">{formatTempC(data.daily[0].tempMaxC)}</strong>{' '}
                L: <strong className="text-white">{formatTempC(data.daily[0].tempMinC)}</strong>
              </span>
              {data.daily[0].sunrise && (
                <span className="inline-flex items-center gap-1">
                  <Sunrise className="w-3.5 h-3.5 text-amber-300" />
                  {formatSunTime(data.daily[0].sunrise)}
                </span>
              )}
              {data.daily[0].sunset && (
                <span className="inline-flex items-center gap-1">
                  <Sunset className="w-3.5 h-3.5 text-orange-300" />
                  {formatSunTime(data.daily[0].sunset)}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Real-time Severe Weather Alerts (Google Weather publicAlerts:lookup) */}
      {activeAlerts.length > 0 && (
        <div className="divide-y divide-amber-200/70">
          {activeAlerts.map((alert) => {
            const sev = formatAlertSeverity(alert.severity);
            const isOpen = expandedAlertId === alert.alertId;
            return (
              <div key={alert.alertId} className={`border-b px-4 sm:px-6 py-3 ${sev.containerClass}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${sev.badgeClass}`}>
                          {sev.label}
                        </span>
                        <h4 className="text-xs sm:text-sm font-bold leading-snug">{alert.title}</h4>
                      </div>
                      {(alert.areaName || alert.publisher) && (
                        <p className="text-[11px] opacity-80 mt-0.5">
                          {[alert.areaName, alert.publisher ? `Issued by ${alert.publisher}` : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpandedAlertId(isOpen ? null : alert.alertId)}
                    className="text-[11px] font-semibold underline shrink-0 cursor-pointer"
                  >
                    {isOpen ? 'Hide' : 'Details'}
                  </button>
                </div>
                {isOpen && (
                  <div className="mt-2.5 space-y-2 text-xs leading-relaxed">
                    {alert.description && <p className="whitespace-pre-line">{alert.description}</p>}
                    {alert.instructions.length > 0 && (
                      <ul className="list-disc pl-5 space-y-1">
                        {alert.instructions.map((ins, i) => (
                          <li key={i}>{ins}</li>
                        ))}
                      </ul>
                    )}
                    {alert.authorityUri && (
                      <a
                        href={alert.authorityUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold underline"
                      >
                        Official source <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Transparent fallback notice if Google Weather API is not yet active */}
      {data.fallbackActive && data.fallbackReason && (
        <div className="bg-amber-50/90 border-b border-amber-200/80 px-4 sm:px-6 py-2.5 flex items-start gap-2 text-xs text-amber-900">
          <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="leading-snug">{data.fallbackReason}</p>
        </div>
      )}

      {/* Metrics Grid */}
      <div className="p-4 sm:p-6 space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <p className="text-[11px] font-medium text-slate-500">Feels like</p>
            <p className="text-base font-bold font-mono tabular-nums text-[#0b1f3a] mt-0.5">
              {formatTempC(data.current.feelsLikeC)}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <p className="text-[11px] font-medium text-slate-500 inline-flex items-center gap-1">
              <Droplets className="w-3.5 h-3.5 text-sky-600" /> Humidity
            </p>
            <p className="text-base font-bold font-mono tabular-nums text-[#0b1f3a] mt-0.5">
              {data.current.humidityPct}%
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <p className="text-[11px] font-medium text-slate-500 inline-flex items-center gap-1">
              <Wind className="w-3.5 h-3.5 text-slate-600" /> Wind
            </p>
            <p className="text-base font-bold font-mono tabular-nums text-[#0b1f3a] mt-0.5">
              {Math.round(data.current.windSpeedKmh)} km/h
              {data.current.windDirectionCardinal ? (
                <span className="ml-1 text-[11px] font-sans font-medium text-slate-500">
                  {data.current.windDirectionCardinal}
                </span>
              ) : null}
            </p>
            {data.current.windGustKmh !== null && data.current.windGustKmh > data.current.windSpeedKmh && (
              <p className="text-[10px] text-slate-500 tabular-nums mt-0.5">
                Gusts {Math.round(data.current.windGustKmh)} km/h
              </p>
            )}
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <p className="text-[11px] font-medium text-slate-500 inline-flex items-center gap-1">
              <CloudRain className="w-3.5 h-3.5 text-blue-600" /> Precipitation
            </p>
            <p className="text-base font-bold font-mono tabular-nums text-[#0b1f3a] mt-0.5">
              {data.current.precipitationMm.toFixed(1)} mm
            </p>
            {data.current.precipitationProbabilityPct !== null && (
              <p className="text-[10px] text-sky-700 tabular-nums mt-0.5">
                {Math.round(data.current.precipitationProbabilityPct)}% chance
              </p>
            )}
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 col-span-2 sm:col-span-1">
            <p className="text-[11px] font-medium text-slate-500 inline-flex items-center gap-1">
              <Sun className="w-3.5 h-3.5 text-amber-500" /> UV Index
            </p>
            <p className="text-base font-bold font-mono tabular-nums text-[#0b1f3a] mt-0.5 flex items-baseline gap-1.5">
              <span>{data.current.uvIndex !== null ? data.current.uvIndex.toFixed(1) : '—'}</span>
              <span className={`text-[11px] font-sans font-semibold ${uvMeta.colorClass}`}>
                {uvMeta.label}
              </span>
            </p>
          </div>
        </div>

        {/* Extended accuracy metrics strip */}
        {secondaryStats.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-3.5 py-2.5 rounded-xl bg-slate-50/70 border border-slate-200/60 text-xs text-slate-600">
            {secondaryStats.map((stat) => (
              <span key={stat.label} className="inline-flex items-center gap-1.5">
                {stat.icon}
                <span className="text-slate-500">{stat.label}:</span>
                <strong className="font-mono tabular-nums text-[#0b1f3a]">{stat.value}</strong>
              </span>
            ))}
          </div>
        )}

        {variant === 'compact' && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#1d4ed8] hover:bg-slate-50 cursor-pointer"
          >
            {expanded ? (
              <>
                Hide hourly &amp; {dayCount}-day forecast <ChevronUp className="w-4 h-4" />
              </>
            ) : (
              <>
                View hourly &amp; {dayCount}-day forecast <ChevronDown className="w-4 h-4" />
              </>
            )}
          </button>
        )}

        {expanded && (
          <>
            {/* Hourly Forecast Strip (Next 24 Hours) with interactive view tabs */}
            {data.hourly.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#0b1f3a]">Hourly forecast (next 24 hours)</h4>
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                    {hourlyTabs.map((tab) => {
                      const active = hourlyTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setHourlyTab(tab.id)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-white text-[#0b1f3a] shadow-xs'
                              : 'text-slate-500 hover:text-[#0b1f3a]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex gap-2.5 overflow-x-auto pb-2 -mx-1 px-1 snap-x">
                  {data.hourly.map((hr, idx) => {
                    const primaryMetric =
                      hourlyTab === 'temp'
                        ? formatTempC(hr.temperatureC)
                        : hourlyTab === 'rain'
                        ? hr.precipitationProbabilityPct !== null
                          ? `${Math.round(hr.precipitationProbabilityPct)}%`
                          : '—'
                        : hourlyTab === 'wind'
                        ? `${Math.round(hr.windSpeedKmh)} km/h`
                        : hr.uvIndex !== null
                        ? `${hr.uvIndex.toFixed(0)}`
                        : '—';

                    const subMetric =
                      hourlyTab === 'temp'
                        ? hr.precipitationProbabilityPct !== null
                          ? `${Math.round(hr.precipitationProbabilityPct)}% rain`
                          : `Feels ${formatTempC(hr.feelsLikeC)}`
                        : hourlyTab === 'rain'
                        ? `${hr.precipitationMm.toFixed(1)} mm`
                        : hourlyTab === 'wind'
                        ? `${hr.humidityPct}% RH`
                        : getUvCategory(hr.uvIndex).label;

                    return (
                      <div
                        key={`${hr.time}-${idx}`}
                        className={`snap-start shrink-0 w-[86px] rounded-xl border p-2.5 text-center transition-colors ${
                          idx === 0
                            ? 'bg-[#eff6ff] border-blue-200'
                            : 'bg-slate-50/70 border-slate-200/80'
                        }`}
                      >
                        <p className="text-[11px] font-semibold text-slate-600">
                          {idx === 0 ? 'Now' : formatHourLabel(hr.time)}
                        </p>
                        <div className="my-2 flex justify-center">
                          <WeatherIcon
                            category={hr.condition.category}
                            isDay={hr.isDay}
                            iconUrl={hr.condition.iconUrl}
                            alt={hr.condition.label}
                            className="w-5 h-5"
                          />
                        </div>
                        <p className="text-sm font-bold font-mono tabular-nums text-[#0b1f3a]">
                          {primaryMetric}
                        </p>
                        <p className="text-[10px] font-medium text-sky-700 mt-0.5 tabular-nums truncate">
                          {subMetric}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 10-Day Interactive Daily Forecast with Daytime / Nighttime breakdown */}
            {data.daily.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#0b1f3a]">{dayCount}-day forecast</h4>
                  <span className="text-[11px] text-slate-500">
                    {data.daily.some((d) => d.daytime || d.nighttime)
                      ? 'Tap any day for daytime & nighttime details'
                      : 'Daily temperature range & rain probability'}
                  </span>
                </div>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 overflow-hidden">
                  {data.daily.map((day, idx) => {
                    const label = formatDailyLabel(day.date, idx);
                    const bar = computeTempBarRange(
                      day.tempMinC,
                      day.tempMaxC,
                      weeklyRange.min,
                      weeklyRange.max
                    );
                    const hasDetails = Boolean(day.daytime || day.nighttime || day.moonPhase);
                    const isSelected = selectedDayDate === day.date;
                    const moonLabel = formatMoonPhase(day.moonPhase);

                    return (
                      <div key={day.date} className="bg-white">
                        <button
                          type="button"
                          onClick={() => {
                            if (!hasDetails) return;
                            setSelectedDayDate(isSelected ? null : day.date);
                          }}
                          aria-expanded={hasDetails ? isSelected : undefined}
                          className={`w-full text-left px-3.5 py-2.5 flex items-center gap-2 sm:gap-4 transition-colors ${
                            hasDetails ? 'hover:bg-slate-50/90 cursor-pointer' : 'cursor-default'
                          } ${isSelected ? 'bg-slate-50' : ''}`}
                        >
                          <div className="w-16 sm:w-20 shrink-0">
                            <p className="text-xs font-bold text-[#0b1f3a]">{label.day}</p>
                            <p className="text-[11px] text-slate-500">{label.dateShort}</p>
                          </div>

                          <div className="flex items-center gap-2 w-28 sm:w-40 shrink-0 min-w-0">
                            <WeatherIcon
                              category={day.condition.category}
                              iconUrl={day.condition.iconUrl}
                              alt={day.condition.label}
                              className="w-5 h-5 shrink-0"
                            />
                            <span className="text-[11px] text-slate-600 truncate">
                              {day.condition.label}
                            </span>
                          </div>

                          <div className="hidden sm:flex items-center gap-1 w-14 text-[11px] text-sky-700 tabular-nums shrink-0">
                            {day.precipitationProbabilityMaxPct !== null
                              ? `${Math.round(day.precipitationProbabilityMaxPct)}%`
                              : '—'}
                          </div>

                          <div className="flex-1 flex items-center gap-2 min-w-0">
                            <span className="w-9 text-right text-xs font-mono tabular-nums text-slate-500 shrink-0">
                              {formatTempC(day.tempMinC)}
                            </span>
                            <div className="flex-1 h-2 rounded-full bg-slate-100 relative overflow-hidden">
                              <div
                                className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-sky-400 via-amber-400 to-orange-500"
                                style={{ left: `${bar.leftPct}%`, width: `${bar.widthPct}%` }}
                              />
                            </div>
                            <span className="w-9 text-xs font-mono font-bold tabular-nums text-[#0b1f3a] shrink-0">
                              {formatTempC(day.tempMaxC)}
                            </span>
                          </div>

                          {hasDetails && (
                            <span className="text-slate-400 shrink-0">
                              {isSelected ? (
                                <ChevronUp className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </span>
                          )}
                        </button>

                        {isSelected && hasDetails && (
                          <div className="px-3.5 pb-3.5 pt-2 bg-slate-50/80 border-t border-slate-100 space-y-2.5">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                              {day.daytime && (
                                <DayPartPanel
                                  title="Daytime (7 AM – 7 PM)"
                                  icon={<Sun className="w-3.5 h-3.5 text-amber-500" />}
                                  part={day.daytime}
                                  isDay={true}
                                />
                              )}
                              {day.nighttime && (
                                <DayPartPanel
                                  title="Nighttime (7 PM – 7 AM)"
                                  icon={<Moon className="w-3.5 h-3.5 text-indigo-500" />}
                                  part={day.nighttime}
                                  isDay={false}
                                />
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
                              {(day.feelsLikeMaxC !== null && day.feelsLikeMaxC !== undefined) ||
                              (day.feelsLikeMinC !== null && day.feelsLikeMinC !== undefined) ? (
                                <span>
                                  Feels like:{' '}
                                  <strong className="font-mono tabular-nums text-[#0b1f3a]">
                                    {day.feelsLikeMinC != null ? formatTempC(day.feelsLikeMinC) : '—'} –{' '}
                                    {day.feelsLikeMaxC != null ? formatTempC(day.feelsLikeMaxC) : '—'}
                                  </strong>
                                </span>
                              ) : null}
                              {day.sunrise && (
                                <span className="inline-flex items-center gap-1">
                                  <Sunrise className="w-3.5 h-3.5 text-amber-500" />
                                  {formatSunTime(day.sunrise)}
                                </span>
                              )}
                              {day.sunset && (
                                <span className="inline-flex items-center gap-1">
                                  <Sunset className="w-3.5 h-3.5 text-orange-500" />
                                  {formatSunTime(day.sunset)}
                                </span>
                              )}
                              {moonLabel && (
                                <span className="inline-flex items-center gap-1">
                                  <Moon className="w-3 h-3 text-slate-500" />
                                  {moonLabel}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {/* Attribution & Cache Metadata */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
          <a
            href={data.attributionUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-[#1d4ed8] hover:underline"
          >
            {data.attribution}
            {isGoogle ? ' · Hyperlocal' : data.fallbackActive ? ' (Fallback)' : ''}
            <ExternalLink className="w-3 h-3" />
          </a>
          <span className="tabular-nums">
            {data.cached ? 'Cached (10m TTL)' : 'Updated live'} ·{' '}
            {new Date(data.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
      </div>
    </section>
  );
}
