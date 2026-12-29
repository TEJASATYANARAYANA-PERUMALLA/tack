import React, { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Heart,
  Star,
  ArrowRight,
  Map as MapIcon,
  LayoutGrid,
  Compass,
  Sparkles,
  TrainFront,
  Plane,
  BusFront,
  Ship,
  ExternalLink,
  Loader2,
  MapPin,
} from 'lucide-react';
import { DESTINATIONS } from '../data/demoData';
import {
  INDIA_CATEGORIES,
  INDIA_DESTINATION_CATALOG,
  filterIndiaCatalog,
  getCatalogImage,
  getDistrictsForState,
  getIndiaCoverageSummary,
  type IndiaCatalogEntry,
} from '../data/indiaCatalog';
import { INDIA_STATES_AND_UTS } from '../data/indiaRegions';
import type { Destination } from '../types/travel';
import { formatINR } from '../utils/calculations';
import { useApp } from '../context/AppContext';
import { apiClient } from '../services/apiClient';
import { ImageWithFallback } from '../components/ui/ImageWithFallback';
import { TripMateMap } from '../components/maps/TripMateMap';
import { PlacesAutocompleteInput, type SelectedPlaceInfo } from '../components/maps/PlacesAutocompleteInput';
import { Modal } from '../components/ui/Modal';
import { Button } from '../components/ui/Button';
import { OfficialAttractionsPanel, TourismBoardsPanel } from '../components/explore/OfficialTourismTabs';

const FEATURED_CATEGORIES: Array<'All' | Destination['region']> = ['All', 'International', 'Heritage', 'Coastal', 'Mountains', 'Wellness', 'Adventure'];

interface HubItem {
  id: string;
  code: string;
  name: string;
  city: string;
  estimatedRoadKm: number;
  estimatedRoadMinutes: number;
  straightLineKm: number;
}

export function ExplorePage() {
  const navigate = useNavigate();
  const { favoriteIds, toggleFavorite, displayCurrency, formatFromINR } = useApp();

  const [mode, setMode] = useState<'featured' | 'india' | 'boards' | 'attractions'>('india');
  const [category, setCategory] = useState<'All' | Destination['region']>('All');
  const [query, setQuery] = useState('');
  const [showMap, setShowMap] = useState(false);

  // India-wide explorer filters
  const [selectedState, setSelectedState] = useState<string>('ALL');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('ALL');
  const [indiaCategory, setIndiaCategory] = useState<string>('ALL');
  const [gemFilter, setGemFilter] = useState<'all' | 'popular' | 'hidden'>('all');
  const [indiaQuery, setIndiaQuery] = useState('');
  const [customPlace, setCustomPlace] = useState<SelectedPlaceInfo | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(36);

  // Nearest-hub detail modal
  const [detailEntry, setDetailEntry] = useState<IndiaCatalogEntry | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailHubs, setDetailHubs] = useState<{
    airports: HubItem[];
    railwayStations: HubItem[];
    busTerminals: HubItem[];
    ferryTerminals: HubItem[];
  } | null>(null);
  const [detailTourismUrl, setDetailTourismUrl] = useState('');

  const coverage = useMemo(() => getIndiaCoverageSummary(), []);

  const stateCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of INDIA_DESTINATION_CATALOG) {
      map.set(e.stateCode, (map.get(e.stateCode) ?? 0) + 1);
    }
    return map;
  }, []);

  const districtsForState = useMemo(
    () => getDistrictsForState(selectedState),
    [selectedState]
  );

  const filteredFeatured = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DESTINATIONS.filter((d) => {
      if (category !== 'All' && d.region !== category) return false;
      if (q && !d.name.toLowerCase().includes(q) && !d.stateOrCountry.toLowerCase().includes(q) && !d.tagline.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [category, query]);

  const filteredIndia = useMemo(
    () =>
      filterIndiaCatalog({
        query: indiaQuery || undefined,
        stateCode: selectedState !== 'ALL' ? selectedState : undefined,
        district: selectedDistrict !== 'ALL' ? selectedDistrict : undefined,
        category: indiaCategory !== 'ALL' ? indiaCategory : undefined,
        hiddenGemsOnly: gemFilter === 'hidden',
        popularOnly: gemFilter === 'popular',
      }),
    [indiaQuery, selectedState, selectedDistrict, indiaCategory, gemFilter]
  );

  const displayedIndia = useMemo(
    () => filteredIndia.slice(0, visibleLimit),
    [filteredIndia, visibleLimit]
  );

  const mapStops = useMemo(() => {
    if (mode === 'featured') {
      return filteredFeatured.map((d) => ({
        id: d.id,
        query: `${d.name}, ${d.stateOrCountry}`,
        label: d.name,
        category: 'destination' as const,
        sublabel: `${d.region} · Best: ${d.bestTimeToVisit}`,
        costLabel: `~${formatINR(d.avgDailyBudgetINR)}/day`,
      }));
    }
    return filteredIndia.slice(0, 45).map((e) => ({
      id: e.slug,
      query: `${e.name}, ${e.district}, ${e.stateName}, India`,
      label: e.name,
      category: 'destination' as const,
      sublabel: `${e.district}, ${e.stateName} · ${e.categories.join(', ')}`,
      costLabel: `~${formatINR(e.avgDailyBudgetINR)}/day`,
      lat: e.lat,
      lng: e.lng,
    }));
  }, [mode, filteredFeatured, filteredIndia]);

  const fallbackPins = useMemo(
    () =>
      (mode === 'featured' ? filteredFeatured : filteredIndia.slice(0, 24)).map((d, idx) => ({
        id: 'slug' in d ? d.slug : d.id,
        label: d.name,
        sublabel: 'stateName' in d ? `${d.district}, ${d.stateName}` : d.stateOrCountry,
        x: 20 + ((idx * 17) % 60),
        y: 24 + ((idx * 23) % 52),
        costLabel: `~${formatINR(d.avgDailyBudgetINR)}/day`,
      })),
    [mode, filteredFeatured, filteredIndia]
  );

  const openIndiaDetail = async (entry: IndiaCatalogEntry) => {
    setDetailEntry(entry);
    setDetailLoading(true);
    setDetailHubs(null);
    setDetailTourismUrl('');
    try {
      const res = await apiClient.getIndiaCatalogDetail(entry.slug);
      setDetailHubs(res.nearbyHubs as unknown as typeof detailHubs);
      setDetailTourismUrl(res.destination.officialTourismUrl || '');
    } catch {
      const region = INDIA_STATES_AND_UTS.find((r) => r.code === entry.stateCode);
      setDetailTourismUrl(region?.officialTourismUrl || '');
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-20">
      <div className="bg-white border-b border-slate-200 py-10 sm:py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#1d4ed8]">
                Explore Destinations · {coverage.statesCoveredCount} States & {coverage.unionTerritoriesCoveredCount} UTs + Global Guides
              </p>
              <h1 className="text-3xl sm:text-4xl font-bold text-[#0b1f3a] tracking-tight mt-1">
                Discover your next route
              </h1>
            </div>
            <div className="inline-flex flex-wrap items-center p-1 bg-slate-100 rounded-xl border border-slate-200 self-start gap-0.5">
              <button
                type="button"
                onClick={() => setMode('india')}
                className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'india' ? 'bg-[#0b1f3a] text-white shadow-sm' : 'text-slate-700 hover:text-[#0b1f3a]'
                }`}
              >
                All India ({coverage.totalDestinations})
              </button>
              <button
                type="button"
                onClick={() => setMode('attractions')}
                className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'attractions' ? 'bg-[#0b1f3a] text-white shadow-sm' : 'text-slate-700 hover:text-[#0b1f3a]'
                }`}
              >
                Attractions & Parks
              </button>
              <button
                type="button"
                onClick={() => setMode('boards')}
                className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'boards' ? 'bg-[#0b1f3a] text-white shadow-sm' : 'text-slate-700 hover:text-[#0b1f3a]'
                }`}
              >
                Tourism Boards (36)
              </button>
              <button
                type="button"
                onClick={() => setMode('featured')}
                className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'featured' ? 'bg-[#0b1f3a] text-white shadow-sm' : 'text-slate-700 hover:text-[#0b1f3a]'
                }`}
              >
                Featured & Global ({DESTINATIONS.length})
              </button>
            </div>
          </div>

          {mode === 'boards' || mode === 'attractions' ? null : mode === 'featured' ? (
            <div className="mt-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {FEATURED_CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategory(c)}
                    className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                      category === c ? 'bg-[#0b1f3a] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter featured guides..."
                  className="w-full md:w-64 px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setShowMap((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    showMap
                      ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {showMap ? <LayoutGrid className="w-4 h-4" /> : <MapIcon className="w-4 h-4" />}
                  {showMap ? 'Grid' : 'Map'}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              {/* Top Filter Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
                <div className="lg:col-span-4">
                  <label htmlFor="india-search" className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Search any Indian place, town, or regional name
                  </label>
                  <PlacesAutocompleteInput
                    id="india-search"
                    value={indiaQuery}
                    onChange={(val) => {
                      setIndiaQuery(val);
                      setCustomPlace(null);
                      setVisibleLimit(36);
                    }}
                    onPlaceSelect={(place) => {
                      setCustomPlace(place);
                      setIndiaQuery(place.city || place.name);
                    }}
                    placeholder="e.g., Araku, Lambasingi, Shillong, అరకు..."
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#1d4ed8] focus:outline-none"
                  />
                </div>
                <div className="lg:col-span-3">
                  <label htmlFor="state-filter" className="block text-[11px] font-semibold text-slate-500 mb-1">
                    State / Union Territory (28 + 8)
                  </label>
                  <select
                    id="state-filter"
                    value={selectedState}
                    onChange={(e) => {
                      setSelectedState(e.target.value);
                      setSelectedDistrict('ALL');
                      setVisibleLimit(36);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="ALL">All States & UTs ({coverage.totalDestinations})</option>
                    <optgroup label="28 States">
                      {INDIA_STATES_AND_UTS.filter((r) => r.type === 'state').map((r) => (
                        <option key={r.code} value={r.code}>
                          {r.name} ({stateCounts.get(r.code) ?? 0})
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="8 Union Territories">
                      {INDIA_STATES_AND_UTS.filter((r) => r.type === 'union_territory').map((r) => (
                        <option key={r.code} value={r.code}>
                          {r.name} ({stateCounts.get(r.code) ?? 0})
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
                <div className="lg:col-span-2">
                  <label htmlFor="district-filter" className="block text-[11px] font-semibold text-slate-500 mb-1">
                    District
                  </label>
                  <select
                    id="district-filter"
                    value={selectedDistrict}
                    onChange={(e) => {
                      setSelectedDistrict(e.target.value);
                      setVisibleLimit(36);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="ALL">All districts ({districtsForState.length})</option>
                    {districtsForState.map((dist) => (
                      <option key={dist} value={dist}>
                        {dist}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="lg:col-span-3 flex items-end gap-2">
                  <div className="flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200 flex-1">
                    {([
                      { id: 'all', label: 'All' },
                      { id: 'popular', label: 'Popular' },
                      { id: 'hidden', label: 'Hidden Gems' },
                    ] as const).map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          setGemFilter(g.id);
                          setVisibleLimit(36);
                        }}
                        className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          gemFilter === g.id ? 'bg-white text-[#0b1f3a] shadow-sm font-semibold' : 'text-slate-600 hover:text-[#0b1f3a]'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowMap((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer shrink-0 ${
                      showMap
                        ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {showMap ? <LayoutGrid className="w-4 h-4" /> : <MapIcon className="w-4 h-4" />}
                    {showMap ? 'Grid' : 'Map'}
                  </button>
                </div>
              </div>

              {/* Category Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                {['ALL', ...INDIA_CATEGORIES].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setIndiaCategory(cat);
                      setVisibleLimit(36);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      indiaCategory === cat
                        ? 'bg-[#1d4ed8] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {cat === 'ALL' ? 'All Categories' : cat}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {showMap && (mode === 'india' || mode === 'featured') && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
          <TripMateMap
            title={mode === 'india' ? 'All-India Destinations Map' : 'Featured Global Destinations Map'}
            stops={mapStops}
            fallbackPins={fallbackPins}
            heightClass="h-[440px]"
            enableNearbyDiscovery
            autoComputeRoute={false}
          />
        </div>
      )}

      {mode === 'boards' ? (
        <TourismBoardsPanel />
      ) : mode === 'attractions' ? (
        <OfficialAttractionsPanel />
      ) : mode === 'featured' ? (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredFeatured.map((dest) => {
            const isFav = favoriteIds.includes(dest.id);
            return (
              <article key={dest.id} className="group bg-white rounded-2xl border border-slate-200 overflow-hidden hover:shadow-lg transition-all flex flex-col">
                <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
                  <Link to={`/explore/${dest.id}`} className="block w-full h-full">
                    <ImageWithFallback src={dest.image} alt={dest.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => toggleFavorite(dest.id, dest.name)}
                    aria-label={isFav ? `Remove ${dest.name} from saved` : `Save ${dest.name}`}
                    className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/90 flex items-center justify-center shadow-sm cursor-pointer"
                  >
                    <Heart className={`w-4.5 h-4.5 ${isFav ? 'fill-red-500 text-red-500' : 'text-slate-700'}`} />
                  </button>
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <p className="text-xs text-slate-500">
                    {dest.region} · {dest.stateOrCountry} · {dest.bestTimeToVisit}
                  </p>
                  <Link to={`/explore/${dest.id}`}>
                    <h2 className="text-xl font-bold text-[#0b1f3a] mt-1 group-hover:text-[#1d4ed8] transition-colors">
                      {dest.name}
                    </h2>
                  </Link>
                  <p className="text-sm text-slate-600 mt-1.5 flex-1">{dest.description}</p>
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-sm text-slate-500">
                      ~<strong className="font-mono tabular-nums text-[#0b1f3a]">{formatFromINR(dest.avgDailyBudgetINR)}</strong>/day
                      {displayCurrency !== 'INR' && (
                        <span className="text-[11px] text-slate-400 ml-1">({formatINR(dest.avgDailyBudgetINR)})</span>
                      )}
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1 text-sm font-medium text-[#0b1f3a]">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" /> {dest.rating}
                      </span>
                      <Link to={`/explore/${dest.id}`} className="text-sm font-semibold text-[#1d4ed8] inline-flex items-center gap-0.5 hover:underline">
                        Guide <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600">
              Showing <strong className="text-[#0b1f3a] tabular-nums">{displayedIndia.length}</strong> of{' '}
              <strong className="text-[#0b1f3a] tabular-nums">{filteredIndia.length}</strong> Indian destinations
              {selectedState !== 'ALL' && (
                <span> in <strong>{INDIA_STATES_AND_UTS.find((r) => r.code === selectedState)?.name}</strong></span>
              )}
            </p>
            {(selectedState !== 'ALL' || selectedDistrict !== 'ALL' || indiaCategory !== 'ALL' || gemFilter !== 'all' || indiaQuery) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedState('ALL');
                  setSelectedDistrict('ALL');
                  setIndiaCategory('ALL');
                  setGemFilter('all');
                  setIndiaQuery('');
                  setCustomPlace(null);
                  setVisibleLimit(36);
                }}
                className="text-xs font-semibold text-[#1d4ed8] hover:underline cursor-pointer"
              >
                Reset all filters
              </button>
            )}
          </div>

          {/* Universal Google Places prompt for ANY town not in curated catalog */}
          {indiaQuery.trim().length >= 2 && (filteredIndia.length === 0 || customPlace) && (
            <div className="bg-white rounded-2xl border border-blue-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[#1d4ed8] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-[#0b1f3a]">
                    Explore "{customPlace?.formattedAddress || indiaQuery.trim()}"
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    YatraSaathi AI accepts any city, district, town, village, or locality worldwide — check nearest verified airports/stations or generate a custom itinerary immediately.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate(`/trains?to=${encodeURIComponent(customPlace?.city || indiaQuery.trim())}`)}
                >
                  Nearest Hubs
                </Button>
                <Button
                  size="sm"
                  onClick={() => navigate(`/planner?destination=${encodeURIComponent(customPlace?.city || indiaQuery.trim())}`)}
                >
                  Plan This Trip <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {displayedIndia.map((entry) => {
              const isFav = favoriteIds.includes(entry.slug);
              return (
                <article
                  key={entry.slug}
                  className="group bg-white rounded-2xl border border-slate-200 overflow-hidden hover:shadow-md transition-all flex flex-col"
                >
                  <div className="relative aspect-[16/10] overflow-hidden bg-slate-100">
                    <button
                      type="button"
                      onClick={() => void openIndiaDetail(entry)}
                      className="block w-full h-full cursor-pointer"
                    >
                      <ImageWithFallback
                        src={getCatalogImage(entry)}
                        alt={entry.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFavorite(entry.slug, entry.name)}
                      aria-label={isFav ? `Remove ${entry.name} from saved` : `Save ${entry.name}`}
                      className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 flex items-center justify-center shadow-sm cursor-pointer"
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-red-500 text-red-500' : 'text-slate-700'}`} />
                    </button>
                    {entry.isHiddenGem && (
                      <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0b1f3a]/85 text-white text-[10px] font-semibold">
                        <Sparkles className="w-3 h-3 text-amber-300" /> Hidden Gem
                      </span>
                    )}
                  </div>
                  <div className="p-4 flex-1 flex flex-col">
                    <p className="text-[11px] font-medium text-[#1d4ed8]">
                      {entry.district} · {entry.stateName}
                    </p>
                    <button
                      type="button"
                      onClick={() => void openIndiaDetail(entry)}
                      className="text-left cursor-pointer"
                    >
                      <h2 className="text-lg font-bold text-[#0b1f3a] mt-0.5 group-hover:text-[#1d4ed8] transition-colors">
                        {entry.name}
                      </h2>
                    </button>
                    <p className="text-xs text-slate-600 mt-1 flex-1 line-clamp-2">{entry.summary}</p>
                    <p className="text-[11px] text-slate-500 mt-2">
                      {entry.categories.slice(0, 3).join(' · ')} · Best: {entry.bestTime}
                    </p>
                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-500">
                        ~<strong className="font-mono tabular-nums text-[#0b1f3a]">{formatFromINR(entry.avgDailyBudgetINR)}</strong>/day
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void openIndiaDetail(entry)}
                          className="text-xs font-semibold text-slate-700 hover:text-[#1d4ed8] cursor-pointer"
                        >
                          Hubs
                        </button>
                        <Link
                          to={`/planner?destination=${encodeURIComponent(`${entry.name}, ${entry.stateName}`)}`}
                          className="text-xs font-semibold text-[#1d4ed8] inline-flex items-center gap-0.5 hover:underline"
                        >
                          Plan <ArrowRight className="w-3 h-3" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {filteredIndia.length > visibleLimit && (
            <div className="flex justify-center pt-4">
              <Button
                variant="outline"
                onClick={() => setVisibleLimit((n) => n + 36)}
              >
                Load more destinations ({filteredIndia.length - visibleLimit} remaining)
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Nearest Verified Hub Modal for any India Catalog Destination */}
      <Modal
        open={Boolean(detailEntry)}
        onClose={() => setDetailEntry(null)}
        title={detailEntry ? detailEntry.name : ''}
        subtitle={detailEntry ? `${detailEntry.district} district, ${detailEntry.stateName}, India` : ''}
        maxWidthClass="max-w-2xl"
      >
        {detailEntry && (
          <div className="space-y-4">
            <p className="text-sm text-slate-700 leading-relaxed">{detailEntry.summary}</p>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span><strong>Categories:</strong> {detailEntry.categories.join(', ')}</span>
              <span>·</span>
              <span><strong>Best Season:</strong> {detailEntry.bestTime}</span>
              <span>·</span>
              <span><strong>Est. Budget:</strong> {formatINR(detailEntry.avgDailyBudgetINR)}/day</span>
            </div>

            {detailLoading ? (
              <div className="py-6 flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#1d4ed8]" />
                Finding nearest verified airports, railway stations, bus terminals & ports...
              </div>
            ) : detailHubs ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {detailHubs.airports[0] && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <p className="font-semibold text-slate-500 flex items-center gap-1.5 mb-1">
                      <Plane className="w-3.5 h-3.5 text-[#1d4ed8]" /> Nearest Airport
                    </p>
                    <p className="font-bold text-[#0b1f3a]">
                      {detailHubs.airports[0].name} <span className="font-mono text-[#1d4ed8]">({detailHubs.airports[0].code})</span>
                    </p>
                    <p className="text-slate-600 font-mono mt-0.5">
                      ~{detailHubs.airports[0].estimatedRoadKm} km road est. ({detailHubs.airports[0].straightLineKm} km air)
                    </p>
                  </div>
                )}
                {detailHubs.railwayStations[0] && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <p className="font-semibold text-slate-500 flex items-center gap-1.5 mb-1">
                      <TrainFront className="w-3.5 h-3.5 text-emerald-700" /> Nearest Railway Station
                    </p>
                    <p className="font-bold text-[#0b1f3a]">
                      {detailHubs.railwayStations[0].name} <span className="font-mono text-emerald-700">({detailHubs.railwayStations[0].code})</span>
                    </p>
                    <p className="text-slate-600 font-mono mt-0.5">
                      ~{detailHubs.railwayStations[0].estimatedRoadKm} km road est. ({detailHubs.railwayStations[0].straightLineKm} km air)
                    </p>
                  </div>
                )}
                {detailHubs.busTerminals[0] && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <p className="font-semibold text-slate-500 flex items-center gap-1.5 mb-1">
                      <BusFront className="w-3.5 h-3.5 text-amber-700" /> Nearest Bus Terminal
                    </p>
                    <p className="font-bold text-[#0b1f3a]">{detailHubs.busTerminals[0].name}</p>
                    <p className="text-slate-600 font-mono mt-0.5">
                      ~{detailHubs.busTerminals[0].estimatedRoadKm} km road est.
                    </p>
                  </div>
                )}
                {detailHubs.ferryTerminals[0] && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <p className="font-semibold text-slate-500 flex items-center gap-1.5 mb-1">
                      <Ship className="w-3.5 h-3.5 text-sky-700" /> Nearest Ferry / Port
                    </p>
                    <p className="font-bold text-[#0b1f3a]">{detailHubs.ferryTerminals[0].name}</p>
                    <p className="text-slate-600 font-mono mt-0.5">
                      {detailHubs.ferryTerminals[0].straightLineKm} km
                    </p>
                  </div>
                )}
              </div>
            ) : null}

            <p className="text-[11px] text-slate-500">
              Hub codes come from the verified reference catalog. Live train/bus/flight schedules require authorized supplier APIs (PROVIDER_NOT_CONFIGURED).
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              {detailTourismUrl ? (
                <a
                  href={detailTourismUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-medium text-[#1d4ed8] inline-flex items-center gap-1 hover:underline"
                >
                  Official {detailEntry.stateName} Tourism <ExternalLink className="w-3 h-3" />
                </a>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const name = detailEntry.name;
                    setDetailEntry(null);
                    navigate(`/trains?from=Hyderabad&to=${encodeURIComponent(name)}`);
                  }}
                >
                  <Compass className="w-3.5 h-3.5" /> Check Routes
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    const target = `${detailEntry.name}, ${detailEntry.stateName}`;
                    setDetailEntry(null);
                    navigate(`/planner?destination=${encodeURIComponent(target)}`);
                  }}
                >
                  Plan Trip <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
