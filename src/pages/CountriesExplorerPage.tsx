import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Globe, Search, Bookmark, Clock, ArrowRight, Landmark } from 'lucide-react';
import { apiClient } from '../services/apiClient';

interface CountryItem {
  isoCode: string;
  name: string;
  continent: string;
  region: string;
  capital: string;
  languagesJson: string[];
  currencyCode: string;
  timezone: string;
  flagEmoji: string;
  isPopular: boolean;
  curatedAttractionCount: number;
}

const CONTINENT_TABS = [
  'All',
  'India',
  'Asia',
  'Europe',
  'Africa',
  'North America',
  'South America',
  'Oceania',
  'Antarctica',
] as const;

const SAVED_COUNTRIES_KEY = 'tripmate_saved_countries_v1';
const RECENT_COUNTRIES_KEY = 'tripmate_recent_countries_v1';

export function CountriesExplorerPage() {
  const [countries, setCountries] = useState<CountryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [continent, setContinent] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [savedCodes, setSavedCodes] = useState<string[]>([]);
  const [recentCodes, setRecentCodes] = useState<string[]>([]);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(SAVED_COUNTRIES_KEY) ?? '[]');
      const r = JSON.parse(localStorage.getItem(RECENT_COUNTRIES_KEY) ?? '[]');
      if (Array.isArray(s)) setSavedCodes(s);
      if (Array.isArray(r)) setRecentCodes(r);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    apiClient
      .listWorldCountries({
        continent: continent === 'All' ? undefined : continent,
        q: search.trim() || undefined,
      })
      .then((res) => {
        if (!active) return;
        setCountries(res.items);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Could not load countries directory.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [continent, search]);

  const toggleSave = (isoCode: string) => {
    setSavedCodes((prev) => {
      const next = prev.includes(isoCode) ? prev.filter((c) => c !== isoCode) : [isoCode, ...prev];
      try {
        localStorage.setItem(SAVED_COUNTRIES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const savedCountries = useMemo(
    () => countries.filter((c) => savedCodes.includes(c.isoCode)),
    [countries, savedCodes]
  );

  const recentCountries = useMemo(
    () =>
      recentCodes
        .map((code) => countries.find((c) => c.isoCode === code))
        .filter((x): x is CountryItem => Boolean(x))
        .slice(0, 6),
    [countries, recentCodes]
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8">
      {/* Header */}
      <section className="rounded-3xl bg-[#0b1f3a] text-white p-6 sm:p-10 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-200 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" /> Complete ISO 3166-1 Global Directory
            </p>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
              Explore All Countries & Territories
            </h1>
            <p className="text-sm text-blue-100/85 leading-relaxed">
              Browse all 249 ISO 3166-1 countries and territories by continent. Open any country for verified landmarks, capital, languages, local currency, timezone, maps, and trip planning.
            </p>
          </div>
          <Link
            to="/temples"
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-white text-[#0b1f3a] text-sm font-semibold hover:bg-blue-50 transition-colors"
          >
            <Landmark className="w-4 h-4 text-[#1d4ed8]" />
            Temples of India
          </Link>
        </div>

        {/* Search */}
        <div className="relative max-w-xl">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by country name, ISO code, capital, or region..."
            aria-label="Search countries"
            className="w-full min-h-[48px] pl-11 pr-4 py-2.5 rounded-2xl bg-white text-sm text-[#0b1f3a] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-400"
          />
        </div>
      </section>

      {/* Continent Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
        {CONTINENT_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setContinent(tab)}
            className={`min-h-[40px] px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              continent === tab
                ? 'bg-[#1d4ed8] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:border-slate-300'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Saved / Recent Quick Row */}
      {(savedCountries.length > 0 || recentCountries.length > 0) && !search && continent === 'All' && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {savedCountries.length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <Bookmark className="w-3.5 h-3.5 text-[#1d4ed8]" /> Saved Countries
              </p>
              <div className="flex flex-wrap gap-2">
                {savedCountries.slice(0, 8).map((c) => (
                  <Link
                    key={c.isoCode}
                    to={`/countries/${c.isoCode}`}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-xl bg-slate-50 hover:bg-blue-50 text-xs font-semibold text-[#0b1f3a] border border-slate-200/70"
                  >
                    <span>{c.flagEmoji}</span> {c.name}
                  </Link>
                ))}
              </div>
            </div>
          )}
          {recentCountries.length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#1d4ed8]" /> Recently Viewed
              </p>
              <div className="flex flex-wrap gap-2">
                {recentCountries.map((c) => (
                  <Link
                    key={c.isoCode}
                    to={`/countries/${c.isoCode}`}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-xl bg-slate-50 hover:bg-blue-50 text-xs font-semibold text-[#0b1f3a] border border-slate-200/70"
                  >
                    <span>{c.flagEmoji}</span> {c.name}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Results Count */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-600">
          {loading ? 'Loading countries…' : (
            <>
              Showing <strong className="text-[#0b1f3a] tabular-nums">{countries.length}</strong>{' '}
              {continent === 'All' ? 'countries & territories' : `results in ${continent}`}
            </>
          )}
        </p>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 text-red-800 p-4 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="h-36 rounded-2xl bg-slate-200/70 animate-pulse" />
          ))}
        </div>
      ) : countries.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-2">
          <p className="text-base font-semibold text-[#0b1f3a]">No matching countries found</p>
          <p className="text-sm text-slate-500">Try clearing your search or choosing All continents.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {countries.map((c) => {
            const isSaved = savedCodes.includes(c.isoCode);
            return (
              <article
                key={c.isoCode}
                className="group bg-white rounded-2xl border border-slate-200/90 hover:border-[#1d4ed8]/40 hover:shadow-md transition-all p-4 sm:p-5 flex flex-col justify-between"
              >
                <div className="flex items-start justify-between gap-3">
                  <Link to={`/countries/${c.isoCode}`} className="flex items-center gap-3 min-w-0">
                    <span className="text-3xl leading-none shrink-0" aria-hidden="true">
                      {c.flagEmoji}
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-[#0b1f3a] group-hover:text-[#1d4ed8] transition-colors truncate">
                        {c.name}
                      </h2>
                      <p className="text-xs text-slate-500 truncate">
                        {c.isoCode} · {c.continent} · {c.region}
                      </p>
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => toggleSave(c.isoCode)}
                    aria-label={isSaved ? `Remove ${c.name} from saved` : `Save ${c.name}`}
                    className={`min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      isSaved
                        ? 'text-[#1d4ed8] bg-blue-50'
                        : 'text-slate-400 hover:text-[#0b1f3a] hover:bg-slate-100'
                    }`}
                  >
                    <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-[#1d4ed8]' : ''}`} />
                  </button>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="truncate">
                    {c.capital ? `Capital: ${c.capital}` : c.timezone || 'Territory'}
                    {c.currencyCode ? ` · ${c.currencyCode}` : ''}
                  </span>
                  <Link
                    to={`/countries/${c.isoCode}`}
                    className="inline-flex items-center gap-1 font-semibold text-[#1d4ed8] hover:underline shrink-0"
                  >
                    {c.curatedAttractionCount > 0 ? `${c.curatedAttractionCount} ${c.curatedAttractionCount === 1 ? 'sight' : 'sights'}` : 'Explore'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
