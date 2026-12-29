import { useEffect, useState } from 'react';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { Film, Search, MapPin, Compass, Clock, ArrowLeft } from 'lucide-react';
import { DestinationVideoExplorer } from '../components/videos/DestinationVideoExplorer';
import { PlacesAutocompleteInput } from '../components/maps/PlacesAutocompleteInput';

const QUICK_DESTINATIONS = [
  'Munnar',
  'Araku Valley',
  'Lambasingi',
  'Jaipur',
  'Paris',
  'Bali',
  'Tokyo',
  'Ladakh',
];

const RECENT_KEY = 'tripmate_recent_video_destinations_v1';

export function VideosPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q')?.trim() || 'Munnar';
  const [draftQuery, setDraftQuery] = useState(initialQuery);
  const [activeDestination, setActiveDestination] = useState(initialQuery);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
      if (Array.isArray(saved)) setRecent(saved.slice(0, 6));
    } catch {
      // Ignore invalid storage
    }
  }, []);

  const commitDestination = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setActiveDestination(clean);
    setDraftQuery(clean);
    setSearchParams({ q: clean });
    setRecent((prev) => {
      const next = [clean, ...prev.filter((p) => p.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/explore'))}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-[#0b1f3a] hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="flex items-center gap-3 text-sm font-medium">
          <Link to="/temples" className="text-slate-600 hover:text-[#1d4ed8] whitespace-nowrap">
            Temples of India
          </Link>
          <span className="text-slate-300">·</span>
          <Link to="/countries" className="text-slate-600 hover:text-[#1d4ed8] whitespace-nowrap">
            World Countries
          </Link>
        </div>
      </div>

      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-6 sm:p-8 shadow-lg space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-200 bg-white/10 px-2.5 py-1 rounded-full">
              <Film className="w-3.5 h-3.5" /> Global Destination Video Explorer
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Watch Before You Go — Anywhere in the World
            </h1>
            <p className="text-xs sm:text-sm text-indigo-100/85">
              Search any Indian town, hill station, district, or international city to browse travel guides, attractions, food, and hidden gems across 18 categories.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/maps?q=${encodeURIComponent(activeDestination)}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white/15 hover:bg-white/25 text-white px-3.5 py-2 rounded-xl border border-white/20 transition-colors"
            >
              <MapPin className="w-4 h-4" /> Explore on Map
            </Link>
            <Link
              to={`/planner?destination=${encodeURIComponent(activeDestination)}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold bg-indigo-500 hover:bg-indigo-400 text-white px-3.5 py-2 rounded-xl transition-colors"
            >
              <Compass className="w-4 h-4" /> Plan Trip
            </Link>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            commitDestination(draftQuery);
          }}
          className="flex flex-col sm:flex-row gap-2.5 max-w-2xl"
        >
          <div className="flex-1 bg-white rounded-xl text-slate-900 overflow-visible">
            <PlacesAutocompleteInput
              value={draftQuery}
              onChange={setDraftQuery}
              onPlaceSelect={(place) => commitDestination(place.name || place.formattedAddress)}
              placeholder="Search Munnar, Araku Valley, Lambasingi, Paris, Bali, Tokyo..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-transparent focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-semibold shrink-0 transition-colors"
          >
            <Search className="w-4 h-4" /> Search Videos
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-indigo-200">Quick Explore:</span>
          {QUICK_DESTINATIONS.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => commitDestination(name)}
              className={`text-xs font-medium px-2.5 py-1 rounded-full border transition-colors ${
                activeDestination.toLowerCase() === name.toLowerCase()
                  ? 'bg-white text-slate-900 border-white'
                  : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
              }`}
            >
              {name}
            </button>
          ))}
        </div>

        {recent.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/10">
            <span className="inline-flex items-center gap-1 text-[11px] text-indigo-200">
              <Clock className="w-3 h-3" /> Recent:
            </span>
            {recent.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => commitDestination(r)}
                className="text-[11px] text-indigo-100 hover:text-white underline-offset-2 hover:underline"
              >
                {r}
              </button>
            ))}
          </div>
        )}
      </div>

      <DestinationVideoExplorer destination={activeDestination} />
    </div>
  );
}
