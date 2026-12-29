import React, { useEffect, useRef, useState } from 'react';
import { Search, MapPin, Loader2, X } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import type { WeatherLocationDTO } from '../../utils/weatherFormat';

interface DestinationWeatherSearchProps {
  onSelectLocation: (loc: WeatherLocationDTO) => void;
  placeholder?: string;
  initialQuery?: string;
}

export function DestinationWeatherSearch({
  onSelectLocation,
  placeholder = 'Search any city or travel destination (e.g., Hyderabad, London, Tokyo)...',
  initialQuery = '',
}: DestinationWeatherSearchProps) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<WeatherLocationDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    const clean = query.trim();
    if (clean.length < 2) {
      setResults([]);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.searchWeatherLocations(clean, 8);
        if (!cancelled) {
          setResults(res.results);
          setOpen(true);
        }
      } catch (err) {
        if (!cancelled) {
          setResults([]);
          setError(err instanceof Error ? err.message : 'Unable to search destinations.');
          setOpen(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (results.length > 0) {
      const top = results[0]!;
      onSelectLocation(top);
      setQuery(top.name);
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <form onSubmit={handleSubmit} className="relative flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => {
              if (results.length > 0 || error) setOpen(true);
            }}
            placeholder={placeholder}
            aria-label="Search city or destination for weather"
            className="w-full pl-10 pr-10 py-3 text-sm bg-white rounded-xl border border-slate-300 text-[#0b1f3a] placeholder:text-slate-400 focus:border-[#1d4ed8] focus:ring-2 focus:ring-[#1d4ed8]/20 focus:outline-none shadow-sm"
          />
          {loading ? (
            <Loader2 className="w-4 h-4 text-[#1d4ed8] animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
          ) : (
            query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setResults([]);
                  setOpen(false);
                }}
                aria-label="Clear weather search"
                className="p-1 text-slate-400 hover:text-slate-700 absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )
          )}
        </div>
        <button
          type="submit"
          disabled={results.length === 0}
          className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] disabled:bg-slate-300 text-white text-sm font-semibold transition-colors shrink-0 w-full sm:w-auto cursor-pointer"
        >
          Show Weather
        </button>
      </form>

      {open && query.trim().length >= 2 && (
        <div
          role="listbox"
          aria-label="Matching destinations"
          className="absolute z-40 mt-2 w-full rounded-xl bg-white border border-slate-200 shadow-xl max-h-80 overflow-y-auto"
        >
          {error && (
            <p className="px-4 py-3 text-xs text-red-700 bg-red-50">{error}</p>
          )}
          {!error && !loading && results.length === 0 && (
            <p className="px-4 py-4 text-xs text-slate-500 text-center">
              No destinations matched &ldquo;{query.trim()}&rdquo;. Try a nearby major city.
            </p>
          )}
          {results.map((loc) => (
            <button
              key={`${loc.id}-${loc.latitude}-${loc.longitude}`}
              type="button"
              role="option"
              onClick={() => {
                onSelectLocation(loc);
                setQuery(loc.name);
                setOpen(false);
              }}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50 border-b border-slate-100 last:border-b-0 transition-colors cursor-pointer"
            >
              <span className="flex items-start gap-2.5 min-w-0">
                <MapPin className="w-4 h-4 text-[#1d4ed8] shrink-0 mt-0.5" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-[#0b1f3a] truncate">
                    {loc.name}
                  </span>
                  <span className="block text-xs text-slate-500 truncate">
                    {[loc.admin1, loc.country, loc.timezone].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </span>
              <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                {loc.latitude.toFixed(2)}, {loc.longitude.toFixed(2)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
