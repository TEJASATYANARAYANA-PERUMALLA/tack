import React, { useEffect, useState, useMemo } from 'react';
import { ExternalLink, Globe2, Landmark, Loader2, MapPin, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../services/apiClient';

type Board = Awaited<ReturnType<typeof apiClient.getTourismBoards>>['boards'][number];
type Attraction = Awaited<ReturnType<typeof apiClient.getTourismAttractions>>['attractions'][number];

export function TourismBoardsPanel() {
  const [boards, setBoards] = useState<Board[]>([]);
  const [directoryUrl, setDirectoryUrl] = useState('https://icpb.in/indian-state-tourism');
  const [loading, setLoading] = useState(true);
  const [regionFilter, setRegionFilter] = useState<'all' | 'state' | 'union_territory'>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    let active = true;
    apiClient.getTourismBoards()
      .then((res) => {
        if (!active) return;
        setBoards(res.boards);
        setDirectoryUrl(res.directorySourceUrl);
      })
      .catch(() => { /* leave empty state */ })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return boards.filter((b) => {
      if (regionFilter !== 'all' && b.regionType !== regionFilter) return false;
      if (q && !b.regionName.toLowerCase().includes(q) && !b.boardName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [boards, regionFilter, query]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-[#0b1f3a]">Official State & UT Tourism Boards Directory</h2>
            <span className="px-2 py-0.5 text-[10px] font-mono font-semibold rounded border bg-blue-50 text-blue-700 border-blue-200">
              VERIFIED_REFERENCE_DATA
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Covering all 28 States and 8 Union Territories with official tourism portal links referenced from the{' '}
            <a href={directoryUrl} target="_blank" rel="noopener noreferrer" className="text-[#1d4ed8] font-medium hover:underline inline-flex items-center gap-0.5">
              ICPB State Tourism Directory <ExternalLink className="w-3 h-3" />
            </a>. Reference directory only — not a booking API.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search state, UT, or board..."
            className="w-56 px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value as 'all' | 'state' | 'union_territory')}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">All (36)</option>
            <option value="state">States (28)</option>
            <option value="union_territory">Union Territories (8)</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#1d4ed8]" /> Loading official state tourism boards...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((board) => (
            <article key={board.regionCode} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 hover:shadow-sm transition-shadow">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[11px] font-mono font-semibold text-[#1d4ed8]">
                    {board.regionCode} · {board.regionType === 'state' ? 'State' : 'Union Territory'}
                  </span>
                  <Globe2 className="w-4 h-4 text-slate-400 shrink-0" />
                </div>
                <h3 className="text-base font-bold text-[#0b1f3a]">{board.regionName}</h3>
                <p className="text-xs text-slate-600">{board.boardName}</p>
              </div>
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-400 font-mono">Verified {board.lastVerifiedDate}</span>
                <a
                  href={board.officialWebsiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-[#1d4ed8] inline-flex items-center gap-1 hover:underline"
                >
                  Official Portal <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

const ATTRACTION_TYPES = [
  { id: 'all', label: 'All Types' },
  { id: 'national_park', label: 'National Parks' },
  { id: 'heritage', label: 'Heritage & UNESCO' },
  { id: 'cultural', label: 'Cultural' },
  { id: 'religious', label: 'Religious & Spiritual' },
  { id: 'nature', label: 'Nature' },
  { id: 'adventure', label: 'Adventure' },
];

export function OfficialAttractionsPanel() {
  const [attractions, setAttractions] = useState<Attraction[]>([]);
  const [portalUrl, setPortalUrl] = useState('https://www.incredibleindia.gov.in/content/incredible-india.html');
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    let active = true;
    apiClient.getTourismAttractions()
      .then((res) => {
        if (!active) return;
        setAttractions(res.attractions);
        setPortalUrl(res.sourceUrl);
      })
      .catch(() => { /* leave empty state */ })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return attractions.filter((a) => {
      if (typeFilter !== 'all' && a.attractionType !== typeFilter) return false;
      if (
        q &&
        !a.name.toLowerCase().includes(q) &&
        !a.stateName.toLowerCase().includes(q) &&
        !a.district.toLowerCase().includes(q) &&
        !a.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [attractions, typeFilter, query]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-[#0b1f3a]">National Parks, Heritage & Official Attractions</h2>
              <span className="px-2 py-0.5 text-[10px] font-mono font-semibold rounded border bg-blue-50 text-blue-700 border-blue-200">
                VERIFIED_REFERENCE_DATA
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Curated landmarks referenced from{' '}
              <a href={portalUrl} target="_blank" rel="noopener noreferrer" className="text-[#1d4ed8] font-medium hover:underline inline-flex items-center gap-0.5">
                Incredible India <ExternalLink className="w-3 h-3" />
              </a>. Discovery reference links only — live park permits/tickets are booked via official state portals.
            </p>
          </div>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search park, fort, temple, state..."
            className="w-full md:w-64 px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {ATTRACTION_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                typeFilter === t.id ? 'bg-[#1d4ed8] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#1d4ed8]" /> Loading curated attractions...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <article key={item.slug} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 hover:shadow-sm transition-shadow">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#1d4ed8] capitalize">
                    {item.attractionType.replace('_', ' ')} {item.isUnescoOrFlagship ? '· Flagship' : ''}
                  </span>
                  <Landmark className="w-4 h-4 text-slate-400 shrink-0" />
                </div>
                <h3 className="text-base font-bold text-[#0b1f3a]">{item.name}</h3>
                <p className="text-[11px] text-slate-500 flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> {item.district}, {item.stateName}
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">{item.description}</p>
              </div>
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-600 hover:text-[#1d4ed8] inline-flex items-center gap-1"
                >
                  Source <ExternalLink className="w-3 h-3" />
                </a>
                <Link
                  to={`/planner?destination=${encodeURIComponent(`${item.name}, ${item.stateName}`)}`}
                  className="font-semibold text-[#1d4ed8] inline-flex items-center gap-1 hover:underline"
                >
                  Plan Visit <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
