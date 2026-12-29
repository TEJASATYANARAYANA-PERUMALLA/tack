import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Landmark,
  Search,
  Map as MapIcon,
  List,
  Compass,
  Globe,
  ExternalLink,
} from 'lucide-react';
import { apiClient } from '../services/apiClient';
import { TempleCard, type TempleCardItem } from '../components/temples/TempleCard';
import { TripMateMap } from '../components/maps/TripMateMap';

interface StateSummary {
  code: string;
  name: string;
  isUnionTerritory: boolean;
  region: string;
  capital: string;
  tourismPortalUrl: string;
  tourismBoardName: string;
  templeCount: number;
  sacredPlaceCount: number;
  totalCount: number;
}

const DEITY_FILTERS = ['ALL', 'Shiva', 'Vishnu', 'Durga', 'Krishna', 'Rama', 'Ganesha', 'Narasimha', 'Kali', 'Murugan', 'Surya', 'Brahma'];
const CIRCUIT_FILTERS = [
  { value: 'all', label: 'All Circuits' },
  { value: 'Jyotirlinga', label: '12 Jyotirlingas' },
  { value: 'Char Dham', label: 'Char Dham' },
  { value: 'Shakti Peetha', label: 'Shakti Peethas' },
  { value: 'Divya Desam', label: 'Divya Desam' },
  { value: 'UNESCO', label: 'UNESCO Heritage' },
  { value: 'Ramayana', label: 'Ramayana Circuit' },
];

export function TemplesExplorerPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialState = searchParams.get('state')?.toUpperCase() || 'ALL';
  const initialTab = searchParams.get('tab') === 'sacred' ? 'sacred' : 'temples';

  const [tab, setTab] = useState<'temples' | 'sacred' | 'states'>(initialTab);
  const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid');
  const [states, setStates] = useState<StateSummary[]>([]);
  const [temples, setTemples] = useState<TempleCardItem[]>([]);
  const [sacredPlaces, setSacredPlaces] = useState<TempleCardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [stateCode, setStateCode] = useState(initialState);
  const [deity, setDeity] = useState('ALL');
  const [circuit, setCircuit] = useState('all');
  const [famousFilter, setFamousFilter] = useState<'all' | 'famous' | 'hidden'>('all');

  useEffect(() => {
    apiClient
      .getIndiaStatesWithCounts()
      .then((res) => setStates(res.items))
      .catch(() => {
        // Non-blocking fallback
      });
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([
      apiClient.searchIndiaTemples({
        q: q.trim() || undefined,
        state: stateCode,
        deity,
        circuit,
        famous: famousFilter,
      }),
      apiClient.listIndiaSacredPlaces({
        q: q.trim() || undefined,
        state: stateCode,
      }),
    ])
      .then(([tRes, sRes]) => {
        if (!active) return;
        setTemples(tRes.items);
        setSacredPlaces(sRes.items);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load temple directory.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [q, stateCode, deity, circuit, famousFilter]);

  const applyState = (code: string) => {
    setStateCode(code);
    setTab('temples');
    const next = new URLSearchParams(searchParams);
    if (code === 'ALL') next.delete('state');
    else next.set('state', code);
    setSearchParams(next);
  };

  const activeItems = tab === 'sacred' ? sacredPlaces : temples;
  const statesOnly = useMemo(() => states.filter((s) => !s.isUnionTerritory), [states]);
  const utsOnly = useMemo(() => states.filter((s) => s.isUnionTerritory), [states]);

  const mapStops = useMemo(
    () =>
      activeItems.slice(0, 15).map((item) => ({
        id: item.slug,
        query: `${item.name} ${item.city} ${item.stateName} India`,
        label: item.name,
        category: 'attraction' as const,
        sublabel: `${item.heritageLabel} · ${item.city}, ${item.stateName}`,
      })),
    [activeItems]
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8">
      {/* Hero Banner */}
      <section className="rounded-3xl bg-[#0b1f3a] text-white p-6 sm:p-10 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-200 flex items-center gap-1.5">
              <Landmark className="w-3.5 h-3.5" /> All 28 States & 8 Union Territories
            </p>
            <h1
              className="text-2xl sm:text-4xl font-extrabold tracking-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Temples & Sacred Heritage of India
            </h1>
            <p className="text-sm text-blue-100/85 leading-relaxed">
              Verified Hindu temples and accurately labeled Buddhist, Jain, Sikh, Christian, and Islamic sacred heritage sites across every Indian state and union territory — complete with maps, tourism sources, and videos.
            </p>
          </div>
          <Link
            to="/countries"
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-white text-[#0b1f3a] text-sm font-semibold hover:bg-blue-50 transition-colors"
          >
            <Globe className="w-4 h-4 text-[#1d4ed8]" />
            World Countries
          </Link>
        </div>

        {/* Search */}
        <div className="relative max-w-2xl">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search Tirupati, Srisailam, Kedarnath, Meenakshi, Kashi, Hampi, Golden Temple..."
            aria-label="Search temples and sacred heritage sites"
            className="w-full min-h-[48px] pl-11 pr-4 py-2.5 rounded-2xl bg-white text-sm text-[#0b1f3a] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-400"
          />
        </div>

        {/* Quick stats line (zero pill clutter) */}
        <p className="text-xs text-blue-200/90 tabular-nums">
          28 States · 8 Union Territories · {temples.length} matching Hindu temples · {sacredPlaces.length} sacred heritage sites
        </p>
      </section>

      {/* Primary Tabs + Grid/Map Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: 'temples', label: `Hindu Temples (${temples.length})` },
            { id: 'sacred', label: `Sacred Heritage (${sacredPlaces.length})` },
            { id: 'states', label: 'All 28 States & 8 UTs' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as 'temples' | 'sacred' | 'states')}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tab === t.id
                  ? 'bg-[#1d4ed8] text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:border-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab !== 'states' && (
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                viewMode === 'grid' ? 'bg-[#0b1f3a] text-white' : 'text-slate-600 hover:text-[#0b1f3a]'
              }`}
            >
              <List className="w-3.5 h-3.5" /> Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                viewMode === 'map' ? 'bg-[#0b1f3a] text-white' : 'text-slate-600 hover:text-[#0b1f3a]'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" /> Map
            </button>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      {tab !== 'states' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white border border-slate-200 rounded-2xl p-4">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">State / Union Territory</span>
            <select
              value={stateCode}
              onChange={(e) => applyState(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm text-[#0b1f3a]"
            >
              <option value="ALL">All 28 States & 8 UTs</option>
              <optgroup label="28 States">
                {statesOnly.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name} ({s.totalCount})
                  </option>
                ))}
              </optgroup>
              <optgroup label="8 Union Territories">
                {utsOnly.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name} ({s.totalCount})
                  </option>
                ))}
              </optgroup>
            </select>
          </label>

          {tab === 'temples' && (
            <>
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Deity</span>
                <select
                  value={deity}
                  onChange={(e) => setDeity(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm text-[#0b1f3a]"
                >
                  {DEITY_FILTERS.map((d) => (
                    <option key={d} value={d}>
                      {d === 'ALL' ? 'All Deities' : d}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Pilgrimage Circuit</span>
                <select
                  value={circuit}
                  onChange={(e) => setCircuit(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm text-[#0b1f3a]"
                >
                  {CIRCUIT_FILTERS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Highlight Type</span>
                <select
                  value={famousFilter}
                  onChange={(e) => setFamousFilter(e.target.value as 'all' | 'famous' | 'hidden')}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm text-[#0b1f3a]"
                >
                  <option value="all">Famous & Offbeat</option>
                  <option value="famous">Famous Major Temples</option>
                  <option value="hidden">Hidden & Offbeat Shrines</option>
                </select>
              </label>
            </>
          )}
        </div>
      )}

      {tab === 'sacred' && (
        <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs sm:text-sm text-slate-700 flex items-start gap-2.5">
          <Compass className="w-4 h-4 text-[#1d4ed8] shrink-0 mt-0.5" />
          <span>
            Each site below is accurately classified by its own heritage tradition (Buddhist Monastery, Jain Temple, Sikh Gurdwara, Church/Basilica, Mosque/Dargah, or Sacred Heritage Site) and never mislabeled as a Hindu temple.
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 text-red-800 p-4 text-sm">
          {error}
        </div>
      )}

      {/* States & UTs Directory Tab */}
      {tab === 'states' ? (
        <div className="space-y-8">
          <section className="space-y-4">
            <h2 className="text-lg font-bold text-[#0b1f3a]">All 28 States</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {statesOnly.map((s) => (
                <div
                  key={s.code}
                  className="bg-white rounded-2xl border border-slate-200 p-4 hover:border-[#1d4ed8]/40 transition-colors flex flex-col justify-between gap-3"
                >
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      {s.code} · {s.region}
                    </p>
                    <h3 className="text-base font-bold text-[#0b1f3a] mt-0.5">{s.name}</h3>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                      {s.templeCount} temples · {s.sacredPlaceCount} sacred sites
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => applyState(s.code)}
                      className="text-xs font-semibold text-[#1d4ed8] hover:underline cursor-pointer"
                    >
                      View Sites
                    </button>
                    <a
                      href={s.tourismPortalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-[#0b1f3a]"
                    >
                      Portal <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-lg font-bold text-[#0b1f3a]">All 8 Union Territories</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {utsOnly.map((s) => (
                <div
                  key={s.code}
                  className="bg-white rounded-2xl border border-slate-200 p-4 hover:border-[#1d4ed8]/40 transition-colors flex flex-col justify-between gap-3"
                >
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      {s.code} · Union Territory
                    </p>
                    <h3 className="text-base font-bold text-[#0b1f3a] mt-0.5">{s.name}</h3>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                      {s.templeCount} temples · {s.sacredPlaceCount} sacred sites
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        if (s.templeCount === 0 && s.sacredPlaceCount > 0) {
                          setStateCode(s.code);
                          setTab('sacred');
                        } else {
                          applyState(s.code);
                        }
                      }}
                      className="text-xs font-semibold text-[#1d4ed8] hover:underline cursor-pointer"
                    >
                      View Sites
                    </button>
                    <a
                      href={s.tourismPortalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-[#0b1f3a]"
                    >
                      Portal <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-52 rounded-2xl bg-slate-200/70 animate-pulse" />
          ))}
        </div>
      ) : activeItems.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center space-y-2">
          <p className="text-base font-semibold text-[#0b1f3a]">No sites match those filters</p>
          <p className="text-sm text-slate-500">
            Try switching to the Sacred Heritage tab or clearing state and deity filters.
          </p>
        </div>
      ) : viewMode === 'map' ? (
        <div className="rounded-2xl overflow-hidden border border-slate-200 bg-white">
          <TripMateMap
            title={tab === 'sacred' ? 'Sacred Heritage Sites of India' : 'Temples of India Map'}
            stops={mapStops}
            heightClass="h-[520px]"
            enableNearbyDiscovery={false}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {activeItems.map((item) => (
            <TempleCard key={item.slug} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
