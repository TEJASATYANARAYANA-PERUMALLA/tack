import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CloudRain,
  Download,
  ExternalLink,
  MapPin,
  Navigation,
  Plus,
  Route,
  Sparkles,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import {
  deleteOfflineTravelPack,
  formatBytes,
  getOfflineStorageQuota,
  listOfflineTravelPacks,
  saveOfflineTravelPack,
  type OfflineTravelPack,
} from '../../utils/offlineMapStore';
import { formatRouteDistance, formatRouteDuration } from '../../utils/map3dTypes';
import type { GlobePlace } from '../../utils/globeExplorer';

type DrawerTab = 'india' | 'journey' | 'weather' | 'offline';

interface Props {
  open: boolean;
  onClose: () => void;
  isDark: boolean;
  isAuthenticated: boolean;
  activePlace: GlobePlace | null;
  onFlyToPlace: (place: GlobePlace) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const INDIA_PRESETS: Record<string, Array<{ id: string; name: string; lat: number; lng: number; category: string }>> = {
  'HYD–BZA–VTZ': [
    { id: 'hyd', name: 'Hyderabad', lat: 17.385, lng: 78.4867, category: 'landmark' },
    { id: 'bza', name: 'Vijayawada', lat: 16.5062, lng: 80.648, category: 'landmark' },
    { id: 'vtz', name: 'Visakhapatnam', lat: 17.6868, lng: 83.2185, category: 'outdoor' },
  ],
  'HYD–TPT–MAA': [
    { id: 'hyd2', name: 'Hyderabad', lat: 17.385, lng: 78.4867, category: 'landmark' },
    { id: 'tpt', name: 'Tirupati', lat: 13.6288, lng: 79.4192, category: 'landmark' },
    { id: 'maa', name: 'Chennai', lat: 13.0827, lng: 80.2707, category: 'landmark' },
  ],
  'Golden Triangle': [
    { id: 'del', name: 'New Delhi', lat: 28.6139, lng: 77.209, category: 'landmark' },
    { id: 'jai', name: 'Jaipur', lat: 26.9124, lng: 75.7873, category: 'landmark' },
    { id: 'agr', name: 'Agra', lat: 27.1767, lng: 78.0081, category: 'landmark' },
  ],
};

const CAPITAL_COORDS: Record<string, { lat: number; lng: number }> = {
  AP: { lat: 16.5062, lng: 80.648 },
  AR: { lat: 27.0844, lng: 93.6053 },
  AS: { lat: 26.1445, lng: 91.7362 },
  BR: { lat: 25.5941, lng: 85.1376 },
  CG: { lat: 21.2514, lng: 81.6296 },
  GA: { lat: 15.4909, lng: 73.8278 },
  GJ: { lat: 23.2156, lng: 72.6369 },
  HR: { lat: 30.7333, lng: 76.7794 },
  HP: { lat: 31.1048, lng: 77.1734 },
  JH: { lat: 23.3441, lng: 85.3096 },
  KA: { lat: 12.9716, lng: 77.5946 },
  KL: { lat: 8.5241, lng: 76.9366 },
  MP: { lat: 23.2599, lng: 77.4126 },
  MH: { lat: 19.076, lng: 72.8777 },
  MN: { lat: 24.817, lng: 93.9368 },
  ML: { lat: 25.5788, lng: 91.8933 },
  MZ: { lat: 23.7271, lng: 92.7176 },
  NL: { lat: 25.6751, lng: 94.1086 },
  OD: { lat: 20.2961, lng: 85.8245 },
  PB: { lat: 30.7333, lng: 76.7794 },
  RJ: { lat: 26.9124, lng: 75.7873 },
  SK: { lat: 27.3389, lng: 88.6065 },
  TN: { lat: 13.0827, lng: 80.2707 },
  TS: { lat: 17.385, lng: 78.4867 },
  TR: { lat: 23.8315, lng: 91.2868 },
  UP: { lat: 26.8467, lng: 80.9462 },
  UK: { lat: 30.3165, lng: 78.0322 },
  WB: { lat: 22.5726, lng: 88.3639 },
  AN: { lat: 11.6234, lng: 92.7265 },
  CH: { lat: 30.7333, lng: 76.7794 },
  DN: { lat: 20.3974, lng: 72.8328 },
  DL: { lat: 28.6139, lng: 77.209 },
  JK: { lat: 34.0837, lng: 74.7973 },
  LA: { lat: 34.1526, lng: 77.5771 },
  LD: { lat: 10.5667, lng: 72.6417 },
  PY: { lat: 11.9416, lng: 79.8083 },
};

export function Phase3ExplorerDrawer({
  open,
  onClose,
  isDark,
  isAuthenticated,
  activePlace,
  onFlyToPlace,
  showToast,
}: Props) {
  const [tab, setTab] = useState<DrawerTab>('india');
  const [indiaData, setIndiaData] = useState<Awaited<ReturnType<typeof apiClient.getIndiaRegionsSummary>> | null>(null);
  const [regionFilter, setRegionFilter] = useState<'all' | 'state' | 'union_territory'>('all');
  const [regionSearch, setRegionSearch] = useState('');

  // Journey builder
  const [stops, setStops] = useState(INDIA_PRESETS['HYD–BZA–VTZ']);
  const [newStopName, setNewStopName] = useState('');
  const [mode, setMode] = useState<'driving' | 'walking' | 'cycling'>('driving');
  const [optimizeOrder, setOptimizeOrder] = useState(false);
  const [roundTrip, setRoundTrip] = useState(false);
  const [routeResult, setRouteResult] = useState<Awaited<ReturnType<typeof apiClient.computeMultiStopRoute>> | null>(null);
  const [routing, setRouting] = useState(false);

  // Weather overlay
  const [weather, setWeather] = useState<Awaited<ReturnType<typeof apiClient.getMapWeatherOverlay>> | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  // Offline packs
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [offlinePacks, setOfflinePacks] = useState<OfflineTravelPack[]>([]);
  const [quota, setQuota] = useState<{ usageBytes: number; quotaBytes: number }>({ usageBytes: 0, quotaBytes: 0 });

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    if (tab === 'india' && !indiaData) {
      apiClient
        .getIndiaRegionsSummary()
        .then(setIndiaData)
        .catch(() => showToast('Unable to load India regions.', 'error'));
    }
    if (tab === 'offline') {
      void listOfflineTravelPacks().then(setOfflinePacks);
      void getOfflineStorageQuota().then(setQuota);
    }
  }, [open, tab, indiaData, showToast]);

  const filteredRegions = useMemo(() => {
    if (!indiaData) return [];
    const q = regionSearch.trim().toLowerCase();
    return indiaData.regions.filter((r) => {
      if (regionFilter !== 'all' && r.type !== regionFilter) return false;
      if (q && !`${r.name} ${r.capital} ${r.code} ${r.zone}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [indiaData, regionFilter, regionSearch]);

  const handleComputeJourney = async () => {
    setRouting(true);
    try {
      const res = await apiClient.computeMultiStopRoute({
        stops,
        mode,
        optimizeOrder,
        roundTrip,
      });
      setRouteResult(res);
      if (res.orderedStops.length >= 2) {
        setStops(
          res.orderedStops.map((s) => ({
            id: s.id,
            name: s.name,
            lat: s.lat,
            lng: s.lng,
            category: s.category ?? 'landmark',
          }))
        );
      }
      showToast(
        res.isRoadRouted ? 'Multi-stop route computed via OSRM.' : 'Showing straight-line fallback estimate.',
        res.isRoadRouted ? 'success' : 'info'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to compute route.', 'error');
    } finally {
      setRouting(false);
    }
  };

  const handleAddStop = () => {
    const q = newStopName.trim();
    if (!q) return;
    const match = Object.values(INDIA_PRESETS)
      .flat()
      .find((p) => p.name.toLowerCase().includes(q.toLowerCase()));
    if (match) {
      setStops((prev) => [...prev, { ...match, id: `${match.id}-${Date.now()}` }]);
      setNewStopName('');
      return;
    }
    if (activePlace) {
      setStops((prev) => [
        ...prev,
        { id: `stop-${Date.now()}`, name: activePlace.name, lat: activePlace.lat, lng: activePlace.lng, category: 'landmark' },
      ]);
      setNewStopName('');
      showToast(`Added active place: ${activePlace.name}`, 'info');
      return;
    }
    showToast('Select a place on the map or enter a preset city (Hyderabad, Vijayawada, Visakhapatnam, Tirupati, Chennai, New Delhi, Jaipur, Agra).', 'info');
  };

  const moveStop = (index: number, dir: -1 | 1) => {
    const next = index + dir;
    if (next < 0 || next >= stops.length) return;
    setStops((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(next, 0, item);
      return copy;
    });
  };

  const handleLoadWeather = async () => {
    const target = activePlace ?? { name: 'Hyderabad', lat: 17.385, lng: 78.4867 };
    setWeatherLoading(true);
    try {
      const w = await apiClient.getMapWeatherOverlay(target.lat, target.lng, target.name);
      setWeather(w);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Weather overlay unavailable.', 'error');
    } finally {
      setWeatherLoading(false);
    }
  };

  const handleSaveCurrentOffline = async () => {
    try {
      const first = stops[0];
      const packKey = routeResult
        ? `route-${stops.map((s) => s.name.slice(0, 3)).join('-')}-${Date.now()}`
        : `dest-${(activePlace?.name ?? 'hyderabad').toLowerCase().replace(/\s+/g, '-')}`;
      const saved = await saveOfflineTravelPack({
        packKey,
        title: routeResult ? `${stops[0]?.name} → ${stops[stops.length - 1]?.name}` : activePlace?.name ?? 'Hyderabad',
        packType: routeResult ? 'route' : 'destination',
        centerLat: routeResult ? first.lat : activePlace?.lat ?? 17.385,
        centerLng: routeResult ? first.lng : activePlace?.lng ?? 78.4867,
        zoomLevel: routeResult ? 7 : 12,
        stops: routeResult
          ? stops.map((s) => ({ name: s.name, lat: s.lat, lng: s.lng, category: s.category }))
          : [{ name: activePlace?.name ?? 'Hyderabad', lat: activePlace?.lat ?? 17.385, lng: activePlace?.lng ?? 78.4867 }],
        notes: routeResult?.routes[0]?.disclaimer ?? 'Saved locally for offline travel reference.',
        distanceMeters: routeResult?.routes[0]?.distanceMeters,
        durationSeconds: routeResult?.routes[0]?.durationSeconds,
        isRoadRouted: routeResult?.isRoadRouted,
        sourceAttribution: 'YatraSaathi Catalog / OpenStreetMap / OSRM',
      });
      if (isAuthenticated) {
        void apiClient
          .saveOfflineMapPackMeta({
            packKey: saved.packKey,
            title: saved.title,
            packType: saved.packType,
            centerLat: saved.centerLat,
            centerLng: saved.centerLng,
            zoomLevel: saved.zoomLevel,
            itemCount: saved.stops.length,
            sizeBytes: saved.sizeBytes,
            includesBaseTiles: false,
            sourceAttribution: saved.sourceAttribution,
          })
          .catch(() => {});
      }
      setOfflinePacks(await listOfflineTravelPacks());
      setQuota(await getOfflineStorageQuota());
      showToast('Saved offline travel pack to this device.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save offline pack.', 'error');
    }
  };

  const handleDeletePack = async (packKey: string) => {
    await deleteOfflineTravelPack(packKey);
    setOfflinePacks(await listOfflineTravelPacks());
    setQuota(await getOfflineStorageQuota());
    showToast('Removed offline pack from this device.', 'info');
  };

  if (!open) return null;

  const surface = isDark
    ? 'bg-slate-900/95 border-slate-700 text-slate-100'
    : 'bg-white/95 border-slate-200 text-slate-900';

  return (
    <div
      className={`fixed sm:absolute top-16 sm:top-4 right-3 sm:right-[96px] bottom-14 sm:bottom-12 z-40 w-[calc(100vw-1.5rem)] sm:w-[390px] rounded-2xl border shadow-2xl backdrop-blur-md flex flex-col overflow-hidden ${surface}`}
      role="dialog"
      aria-label="Phase 3 Geospatial Explorer Tools"
    >
      <div className={`flex items-center justify-between px-4 py-3 border-b ${isDark ? 'border-slate-700' : 'border-slate-200'}`}>
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#1d4ed8]" />
          <span className="text-sm font-bold">Global Explorer Tools</span>
        </div>
        <button type="button" onClick={onClose} aria-label="Close Explorer Tools" className="p-1 rounded-lg hover:bg-slate-500/20 cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className={`grid grid-cols-4 border-b text-[11px] font-medium ${isDark ? 'border-slate-700' : 'border-slate-200'}`}>
        {([
          { id: 'india', label: 'India 36' },
          { id: 'journey', label: 'Journey' },
          { id: 'weather', label: 'Weather' },
          { id: 'offline', label: 'Offline' },
        ] as Array<{ id: DrawerTab; label: string }>).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`py-2.5 cursor-pointer transition-colors ${
              tab === t.id ? 'bg-[#1d4ed8] text-white' : isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
        {tab === 'india' && (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">
                {indiaData ? `${indiaData.statesCount} States · ${indiaData.unionTerritoriesCount} UTs` : 'Loading India…'}
              </span>
              <div className="flex gap-1">
                {(['all', 'state', 'union_territory'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setRegionFilter(f)}
                    className={`px-2 py-0.5 rounded border text-[10px] cursor-pointer ${
                      regionFilter === f
                        ? 'bg-[#0b1f3a] text-white border-[#0b1f3a]'
                        : isDark
                        ? 'border-slate-700 text-slate-300'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {f === 'all' ? 'All' : f === 'state' ? 'States' : 'UTs'}
                  </button>
                ))}
              </div>
            </div>
            <input
              value={regionSearch}
              onChange={(e) => setRegionSearch(e.target.value)}
              placeholder="Search state, UT, or capital…"
              className={`w-full px-3 py-1.5 rounded-lg border text-xs ${
                isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200'
              }`}
            />
            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
              {filteredRegions.map((r) => {
                const coords = CAPITAL_COORDS[r.code] ?? { lat: 20.5937, lng: 78.9629 };
                return (
                  <div
                    key={r.code}
                    className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${
                      isDark ? 'border-slate-700 bg-slate-800/60' : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate">
                        {r.name}{' '}
                        <span className="text-[10px] opacity-65">({r.type === 'union_territory' ? 'UT' : 'State'})</span>
                      </p>
                      <p className="text-[11px] opacity-75 truncate">
                        Capital: {r.capital} · {r.templeCount} temples · {r.destinationCount} spots
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onFlyToPlace({
                            id: `in-region-${r.code}`,
                            name: r.name,
                            subtitle: `${r.capital} · ${r.zone}`,
                            country: 'India',
                            region: r.name,
                            category: 'city',
                            lat: coords.lat,
                            lng: coords.lng,
                            sourceName: 'YatraSaathi India 28+8 Registry',
                          })
                        }
                        className="px-2 py-1 rounded-lg bg-[#1d4ed8] text-white text-[10px] cursor-pointer"
                      >
                        Fly
                      </button>
                      {r.officialTourismUrl && (
                        <a
                          href={r.officialTourismUrl}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Official tourism site for ${r.name}`}
                          className="p-1 rounded hover:bg-slate-500/20"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {tab === 'journey' && (
          <>
            <div className="flex flex-wrap gap-1.5">
              {Object.keys(INDIA_PRESETS).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setStops(INDIA_PRESETS[preset]);
                    setRouteResult(null);
                  }}
                  className={`px-2 py-1 rounded-lg border text-[10px] font-medium cursor-pointer ${
                    isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              {stops.map((s, idx) => (
                <div
                  key={s.id}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                    isDark ? 'border-slate-700 bg-slate-800/60' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <span className="truncate font-medium">
                    {idx + 1}. {s.name}
                  </span>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button type="button" onClick={() => moveStop(idx, -1)} className="p-1 hover:bg-slate-500/20 rounded cursor-pointer" aria-label="Move up">
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button type="button" onClick={() => moveStop(idx, 1)} className="p-1 hover:bg-slate-500/20 rounded cursor-pointer" aria-label="Move down">
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    {stops.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setStops((prev) => prev.filter((x) => x.id !== s.id))}
                        className="p-1 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                        aria-label="Remove stop"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex gap-1.5">
              <input
                value={newStopName}
                onChange={(e) => setNewStopName(e.target.value)}
                placeholder="Add preset city or active place…"
                className={`flex-1 px-2.5 py-1.5 rounded-lg border text-xs ${
                  isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200'
                }`}
              />
              <button
                type="button"
                onClick={handleAddStop}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 cursor-pointer"
                aria-label="Add stop"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as 'driving' | 'walking' | 'cycling')}
                className={`px-2 py-1.5 rounded-lg border text-xs ${
                  isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200'
                }`}
              >
                <option value="driving">Driving</option>
                <option value="walking">Walking</option>
                <option value="cycling">Cycling</option>
              </select>
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={optimizeOrder} onChange={(e) => setOptimizeOrder(e.target.checked)} />
                Optimize
              </label>
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={roundTrip} onChange={(e) => setRoundTrip(e.target.checked)} />
                Round-trip
              </label>
            </div>

            <button
              type="button"
              onClick={() => void handleComputeJourney()}
              disabled={routing}
              className="w-full py-2 rounded-xl bg-[#1d4ed8] hover:bg-blue-700 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Route className="w-3.5 h-3.5" /> {routing ? 'Calculating…' : 'Calculate Multi-Stop Route'}
            </button>

            {routeResult && routeResult.routes[0] && (
              <div className={`rounded-xl border p-3 space-y-1.5 ${isDark ? 'border-slate-700 bg-slate-800/70' : 'border-blue-200 bg-blue-50/70'}`}>
                <div className="flex items-center justify-between font-semibold">
                  <span>{formatRouteDistance(routeResult.routes[0].distanceMeters)}</span>
                  <span>
                    {routeResult.isRoadRouted ? formatRouteDuration(routeResult.routes[0].durationSeconds) : 'Straight-line'}
                  </span>
                </div>
                <p className="text-[11px] opacity-80">
                  Provider: {routeResult.providerName} · Live traffic: Unavailable
                </p>
                {routeResult.distanceSavedKm > 0 && (
                  <p className="text-[11px] text-emerald-700 font-medium">
                    Optimized stop order saved ~{routeResult.distanceSavedKm.toFixed(1)} km.
                  </p>
                )}
                <p className="text-[10px] opacity-75">{routeResult.routes[0].disclaimer}</p>
                <button
                  type="button"
                  onClick={() => void handleSaveCurrentOffline()}
                  className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0b1f3a] text-white text-[11px] cursor-pointer"
                >
                  <Download className="w-3 h-3" /> Save Route Offline
                </button>
              </div>
            )}
          </>
        )}

        {tab === 'weather' && (
          <>
            <p className="opacity-80">
              Active point: <strong>{activePlace?.name ?? 'Hyderabad (default)'}</strong>
            </p>
            <button
              type="button"
              onClick={() => void handleLoadWeather()}
              disabled={weatherLoading}
              className="w-full py-2 rounded-xl bg-[#1d4ed8] hover:bg-blue-700 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <CloudRain className="w-3.5 h-3.5" /> {weatherLoading ? 'Fetching Open-Meteo…' : 'Load Live Weather Overlay'}
            </button>
            {weather && (
              <div className={`rounded-xl border p-3.5 space-y-2 ${isDark ? 'border-slate-700 bg-slate-800/70' : 'border-slate-200 bg-slate-50'}`}>
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">{weather.locationName}</span>
                  <span className="text-lg font-bold tabular-nums">{Math.round(weather.temperatureC)}°C</span>
                </div>
                <p className="text-xs opacity-85">{weather.conditionLabel} · Feels like {Math.round(weather.feelsLikeC)}°C</p>
                <div className="grid grid-cols-3 gap-1.5 text-[11px] pt-1">
                  <span>Rain: <strong>{weather.precipitationProbabilityPct}%</strong></span>
                  <span>Wind: <strong>{Math.round(weather.windSpeedKmh)} km/h</strong></span>
                  <span>Humidity: <strong>{weather.humidityPct}%</strong></span>
                </div>
                <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                  {weather.outdoorAdvisory}
                </p>
                <p className="text-[10px] opacity-70">{weather.disclaimer}</p>
              </div>
            )}
          </>
        )}

        {tab === 'offline' && (
          <>
            <div className="flex items-center justify-between">
              <span className={`inline-flex items-center gap-1.5 font-semibold ${online ? 'text-emerald-600' : 'text-amber-600'}`}>
                {online ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                {online ? 'Online' : 'Offline Mode'}
              </span>
              <span className="text-[11px] opacity-75 tabular-nums">
                Used: {formatBytes(quota.usageBytes)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleSaveCurrentOffline()}
              className="w-full py-2 rounded-xl bg-[#0b1f3a] text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Save Active Place / Route Offline
            </button>

            <p className="text-[10px] opacity-75 leading-relaxed">
              Destination details, coordinates, and calculated routes are stored locally in browser IndexedDB for offline access. Full offline street map tiles require a self-hosted PMTiles archive.
            </p>

            {offlinePacks.length === 0 ? (
              <div className={`rounded-xl border border-dashed p-4 text-center opacity-70 ${isDark ? 'border-slate-700' : 'border-slate-300'}`}>
                No offline travel packs saved yet.
              </div>
            ) : (
              <div className="space-y-2">
                {offlinePacks.map((p) => (
                  <div
                    key={p.packKey}
                    className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${
                      isDark ? 'border-slate-700 bg-slate-800/60' : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{p.title}</p>
                      <p className="text-[10px] opacity-75">
                        {p.packType} · {p.stops.length} stop(s) · {formatBytes(p.sizeBytes)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onFlyToPlace({
                            id: p.packKey,
                            name: p.title,
                            country: 'Saved Offline',
                            category: 'destination',
                            lat: p.centerLat,
                            lng: p.centerLng,
                            sourceName: p.sourceAttribution,
                          })
                        }
                        className="p-1.5 rounded-lg bg-[#1d4ed8] text-white cursor-pointer"
                        aria-label="Open offline pack on map"
                      >
                        <Navigation className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeletePack(p.packKey)}
                        className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
                        aria-label="Delete offline pack"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <div className={`px-4 py-2 border-t text-[10px] flex items-center gap-1 opacity-70 ${isDark ? 'border-slate-700' : 'border-slate-200'}`}>
        <MapPin className="w-3 h-3 shrink-0" />
        Verified coordinates only · Zero fabricated routes or weather
      </div>
    </div>
  );
}
