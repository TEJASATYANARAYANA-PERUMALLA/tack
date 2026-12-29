import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Compass,
  ExternalLink,
  Film,
  Globe,
  Landmark,
  MapPin,
  Clock,
  Languages,
  Banknote,
} from 'lucide-react';
import { apiClient } from '../services/apiClient';
import { TripMateMap } from '../components/maps/TripMateMap';
import { WeatherCard } from '../components/weather/WeatherCard';

type CountryDetailPayload = Awaited<ReturnType<typeof apiClient.getWorldCountryDetail>>;

const RECENT_COUNTRIES_KEY = 'tripmate_recent_countries_v1';

export function CountryDetailPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();

  const [data, setData] = useState<CountryDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    apiClient
      .getWorldCountryDetail(code)
      .then((res) => {
        if (!active) return;
        setData(res);
        try {
          const prev = JSON.parse(localStorage.getItem(RECENT_COUNTRIES_KEY) ?? '[]');
          const next = [
            res.country.isoCode,
            ...(Array.isArray(prev) ? prev.filter((c: string) => c !== res.country.isoCode) : []),
          ].slice(0, 10);
          localStorage.setItem(RECENT_COUNTRIES_KEY, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load country details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-5">
        <div className="h-10 w-32 bg-slate-200 rounded-xl animate-pulse" />
        <div className="h-52 bg-slate-200 rounded-3xl animate-pulse" />
        <div className="h-72 bg-slate-200 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center space-y-4">
        <h1 className="text-xl font-bold text-[#0b1f3a]">Country not found</h1>
        <p className="text-sm text-slate-600">{error || 'Invalid ISO country code.'}</p>
        <Link
          to="/countries"
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#1d4ed8] text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Back to World Countries
        </Link>
      </div>
    );
  }

  const { country, attractions, dynamicPlacesFallbackQuery, indiaSummary } = data;
  const mapStops =
    attractions.length > 0
      ? attractions.map((a) => ({
          id: a.slug,
          query: `${a.name} ${a.city} ${country.name}`,
          label: a.name,
          category: 'attraction' as const,
          sublabel: `${a.category} · ${a.city}`,
        }))
      : [
          {
            id: country.isoCode,
            query: dynamicPlacesFallbackQuery,
            label: country.capital || country.name,
            category: 'destination' as const,
            sublabel: `${country.region} · ${country.continent}`,
          },
        ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/countries'))}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-[#0b1f3a] hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <Link to="/countries" className="text-sm font-semibold text-[#1d4ed8] hover:underline">
          All 249 Countries
        </Link>
      </div>

      {/* Hero */}
      <section className="rounded-3xl bg-[#0b1f3a] text-white p-6 sm:p-10 space-y-6">
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-5xl sm:text-6xl leading-none" aria-hidden="true">
            {country.flagEmoji}
          </span>
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-200 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" /> {country.isoCode} · {country.continent} · {country.region}
            </p>
            <h1
              className="text-2xl sm:text-4xl font-extrabold tracking-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {country.name}
            </h1>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-white/15 text-sm">
          <div>
            <p className="text-[11px] uppercase tracking-wide text-blue-200 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" /> Capital
            </p>
            <p className="font-semibold mt-1">{country.capital || 'Territory'}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wide text-blue-200 flex items-center gap-1">
              <Languages className="w-3.5 h-3.5" /> Languages
            </p>
            <p className="font-semibold mt-1">{country.languagesJson.join(', ') || '—'}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wide text-blue-200 flex items-center gap-1">
              <Banknote className="w-3.5 h-3.5" /> Local Currency
            </p>
            <p className="font-semibold mt-1">{country.currencyCode || '—'}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wide text-blue-200 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> Timezone
            </p>
            <p className="font-semibold mt-1 tabular-nums">{country.timezone || '—'}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            to={`/planner?destination=${encodeURIComponent(country.capital || country.name)}`}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-blue-600 text-white text-sm font-semibold transition-colors"
          >
            <Compass className="w-4 h-4" /> Plan Trip to {country.name}
          </Link>
          <Link
            to={`/videos?q=${encodeURIComponent(country.capital || country.name)}`}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-semibold border border-white/20 transition-colors"
          >
            <Film className="w-4 h-4" /> Watch Videos
          </Link>
          {country.isoCode === 'IN' && (
            <Link
              to="/temples"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-white text-[#0b1f3a] hover:bg-blue-50 text-sm font-semibold transition-colors"
            >
              <Landmark className="w-4 h-4 text-[#1d4ed8]" />
              Explore {indiaSummary?.temples ?? 73} Temples (28+8)
            </Link>
          )}
        </div>
      </section>

      {/* Verified Attractions */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-bold text-[#0b1f3a]">
            {attractions.length > 0 ? 'Verified Highlights & Landmarks' : 'Dynamic Exploration'}
          </h2>
          <span className="text-xs text-slate-500">
            Pricing across YatraSaathi defaults to INR (₹); local supplier quotes in {country.currencyCode || 'local currency'} may apply.
          </span>
        </div>

        {attractions.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {attractions.map((a) => (
              <article
                key={a.slug}
                className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 hover:border-[#1d4ed8]/40 transition-colors"
              >
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#1d4ed8]">
                    {a.category}
                    {a.isUnesco ? ' · UNESCO World Heritage' : ''}
                  </p>
                  <h3 className="text-base font-bold text-[#0b1f3a]">{a.name}</h3>
                  <p className="text-xs text-slate-500">{a.city}</p>
                  <p className="text-sm text-slate-600 leading-relaxed pt-1">{a.shortDescription}</p>
                </div>
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">{a.bestSeason || 'Check season'}</span>
                  <a
                    href={a.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#1d4ed8] hover:underline shrink-0"
                  >
                    {a.sourceName} <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-6 text-sm text-slate-700 space-y-2">
            <p>
              We do not show fabricated attractions for <strong>{country.name}</strong>. Use the live Google Map below, search any city inside our AI Trip Planner, or browse verified travel videos for <strong>{dynamicPlacesFallbackQuery}</strong>.
            </p>
          </div>
        )}
      </section>

      <WeatherCard
        query={country.capital ? `${country.capital}, ${country.name}` : country.name}
        locationName={country.capital || country.name}
        country={country.name}
        heading={`Live Weather in ${country.capital || country.name}`}
        variant="compact"
      />

      {/* Interactive Map */}
      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#0b1f3a]">Interactive Map — {country.name}</h2>
          <Link
            to={`/maps?q=${encodeURIComponent(country.capital || country.name)}`}
            className="text-xs font-semibold text-[#1d4ed8] hover:underline"
          >
            Open Full Maps Explorer
          </Link>
        </div>
        <TripMateMap
          title={country.name}
          stops={mapStops}
          heightClass="h-[420px]"
          enableNearbyDiscovery={true}
        />
      </section>
    </div>
  );
}
