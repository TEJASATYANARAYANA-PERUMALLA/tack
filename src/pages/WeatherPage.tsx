import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { CloudSun, Compass, ShieldCheck, Globe, CheckCircle2, AlertTriangle } from 'lucide-react';
import { DestinationWeatherSearch } from '../components/weather/DestinationWeatherSearch';
import { WeatherCard } from '../components/weather/WeatherCard';
import { apiClient } from '../services/apiClient';
import type { WeatherLocationDTO, WeatherProviderStatusDTO } from '../utils/weatherFormat';

const FEATURED_CITIES: Array<{
  name: string;
  country: string;
  admin1?: string;
  lat: number;
  lng: number;
}> = [
  { name: 'Hyderabad', admin1: 'Telangana', country: 'India', lat: 17.385, lng: 78.4867 },
  { name: 'Mumbai', admin1: 'Maharashtra', country: 'India', lat: 19.076, lng: 72.8777 },
  { name: 'Delhi', admin1: 'Delhi', country: 'India', lat: 28.6139, lng: 77.209 },
  { name: 'London', admin1: 'England', country: 'United Kingdom', lat: 51.5072, lng: -0.1276 },
  { name: 'Singapore', country: 'Singapore', lat: 1.3521, lng: 103.8198 },
];

export function WeatherPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const qParam = searchParams.get('q')?.trim() || '';
  const [providerStatus, setProviderStatus] = useState<WeatherProviderStatusDTO | null>(null);

  const [selected, setSelected] = useState<{
    lat?: number;
    lng?: number;
    query?: string;
    name: string;
    country?: string;
    admin1?: string;
  }>(() => {
    if (qParam) {
      return { query: qParam, name: qParam };
    }
    const def = FEATURED_CITIES[0]!;
    return {
      lat: def.lat,
      lng: def.lng,
      name: def.name,
      country: def.country,
      admin1: def.admin1,
    };
  });

  useEffect(() => {
    let active = true;
    apiClient
      .getWeatherStatus()
      .then((res) => {
        if (active) setProviderStatus(res);
      })
      .catch(() => {
        // Non-fatal: card will still display active provider metadata
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (qParam && qParam.toLowerCase() !== selected.name.toLowerCase()) {
      setSelected({ query: qParam, name: qParam });
    }
  }, [qParam, selected.name]);

  const handleSelectLocation = (loc: WeatherLocationDTO) => {
    setSelected({
      lat: loc.latitude,
      lng: loc.longitude,
      name: loc.name,
      country: loc.country,
      admin1: loc.admin1,
    });
    setSearchParams({ q: loc.name });
  };

  const handleQuickCity = (city: (typeof FEATURED_CITIES)[number]) => {
    setSelected({
      lat: city.lat,
      lng: city.lng,
      name: city.name,
      country: city.country,
      admin1: city.admin1,
    });
    setSearchParams({ q: city.name });
  };

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-16">
      {/* Header Banner */}
      <div className="bg-[#0b1f3a] text-white border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-300 inline-flex items-center gap-1.5">
                <CloudSun className="w-4 h-4" /> Hyperlocal Live Travel Weather
              </p>
              <h1
                className="text-3xl sm:text-4xl font-bold tracking-tight"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Destination Weather Explorer
              </h1>
              <p className="text-sm text-slate-300 max-w-2xl">
                Check live conditions, real-time weather alerts, hourly Temp/Rain/Wind/UV trends, and 10-day daytime &amp; nighttime forecasts powered by the Google Maps Platform Weather API.
              </p>
            </div>
            <Link
              to={`/planner?destination=${encodeURIComponent(selected.name)}`}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-sm font-semibold text-white transition-colors shrink-0"
            >
              <Compass className="w-4 h-4" /> Plan Trip to {selected.name}
            </Link>
          </div>

          <div className="max-w-3xl">
            <DestinationWeatherSearch onSelectLocation={handleSelectLocation} />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-slate-400 mr-1">Popular destinations:</span>
            {FEATURED_CITIES.map((city) => {
              const active = selected.name.toLowerCase() === city.name.toLowerCase();
              return (
                <button
                  key={city.name}
                  type="button"
                  onClick={() => handleQuickCity(city)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-[#0b1f3a] font-semibold'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {city.name}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Forecast */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        <WeatherCard
          lat={selected.lat}
          lng={selected.lng}
          query={selected.query}
          locationName={selected.name}
          country={selected.country}
          admin1={selected.admin1}
          variant="full"
          heading="Selected Travel Destination Forecast"
        />

        {/* Provider & Accuracy Cards */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 flex items-start gap-3">
            {providerStatus?.googleWeatherConfigured ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : providerStatus ? (
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-[#0b1f3a]">
                {providerStatus === null
                  ? 'Google Weather API'
                  : providerStatus.googleWeatherConfigured
                  ? 'Google Weather API Active'
                  : 'Google Weather API Connecting'}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                {providerStatus?.note ||
                  'All weather and geocoding calls run securely through the YatraSaathi AI backend so API keys stay server-side with 10-minute forecast caching.'}
              </p>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5 flex items-start gap-3">
            <Globe className="w-5 h-5 text-[#1d4ed8] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-[#0b1f3a]">Integrated Everywhere You Plan</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Live forecasts also appear directly inside destination guides, temple heritage pages, country profiles, and the Trip Planner alongside your daily itinerary stops.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
